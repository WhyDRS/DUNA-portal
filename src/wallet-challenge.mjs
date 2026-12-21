import { randomBytes } from "node:crypto";
import { Keypair, StrKey } from "@stellar/stellar-sdk";

const PURPOSE = "whydrs-duna:wallet-sign-in:v1";

function validOrigin(origin) {
  if (typeof origin !== "string") return false;
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && url.origin === origin;
  } catch {
    return false;
  }
}

function payload(record) {
  return JSON.stringify([
    PURPOSE, record.origin, record.account, record.nonce, record.expiresAt,
  ]);
}

function validAccount(account) {
  return typeof account === "string" && StrKey.isValidEd25519PublicKey(account);
}

/**
 * Server-only wallet proof. Caller must bind the expected account to its own
 * authentication flow and check its member registry before creating a session.
 * No wallet extension adapter, login endpoint, or persistent store is supplied.
 *
 * Store contract:
 * - insert(record): atomically insert a nonce if absent; return true if inserted.
 * - read(nonce): return a record copy, or null.
 * - consume(expected, now): atomically delete the exact matching record only if
 *   it remains unexpired at consumption (check the backing store's current time
 *   as well if it has one). Return true only for the successful deletion.
 * Store implementations must expire unused records independently.
 */
export function createWalletChallengeService({ origin, store, ttlMs = 120_000, clock = Date.now }) {
  if (!validOrigin(origin) || !Number.isSafeInteger(ttlMs) || ttlMs < 1 || ttlMs > 300_000) {
    throw new TypeError("Expected a canonical HTTPS origin and a TTL of 1–300000 ms");
  }
  if (!store || ["insert", "read", "consume"].some((name) => typeof store[name] !== "function")) {
    throw new TypeError("Expected an atomic wallet challenge store");
  }
  return {
    async issue({ account }) {
      if (!validAccount(account)) throw new TypeError("Expected a Stellar public key");
      const record = Object.freeze({
        origin, account, nonce: randomBytes(32).toString("hex"), expiresAt: clock() + ttlMs,
      });
      if (!await store.insert(record)) throw new Error("Could not allocate wallet challenge");
      return { ...record, message: payload(record) };
    },
    async verify({ account, nonce, signature }) {
      if (!validAccount(account) || typeof nonce !== "string" || !/^[0-9a-f]{64}$/.test(nonce)
          || !(signature instanceof Uint8Array) || signature.length !== 64) return false;
      const record = await store.read(nonce);
      if (!record || record.origin !== origin || record.account !== account || record.nonce !== nonce
          || !Number.isSafeInteger(record.expiresAt) || record.expiresAt <= clock()) return false;
      if (!Keypair.fromPublicKey(account).verify(Buffer.from(payload(record), "utf8"), signature)) {
        return false;
      }
      const now = clock();
      return record.expiresAt > now && await store.consume(record, now) === true;
    },
  };
}
