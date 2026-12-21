import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { createWalletChallengeService } from "../src/wallet-challenge.mjs";

const origin = "https://duna.example";
const key = Keypair.random();
const account = key.publicKey();

function fixture() {
  const records = new Map();
  let now = 50;
  const store = {
    async insert(record) {
      if (records.has(record.nonce)) return false;
      records.set(record.nonce, { ...record });
      return true;
    },
    async read(nonce) {
      const record = records.get(nonce);
      return record ? { ...record } : null;
    },
    async consume(record, checkTime) {
      await Promise.resolve();
      const current = records.get(record.nonce);
      if (!current || current.expiresAt <= Math.max(now, checkTime)
          || Object.keys(record).some((field) => current[field] !== record[field])) return false;
      return records.delete(record.nonce);
    },
  };
  const options = { origin, store, ttlMs: 10, clock: () => now };
  return { options, service: createWalletChallengeService(options), tick: () => { now += 10; } };
}

function proof(challenge, signer = key, message = challenge.message) {
  return { account, nonce: challenge.nonce, signature: signer.sign(Buffer.from(message)) };
}

test("issues a unique, expiring, domain-separated proof and rejects replay", async () => {
  const { service } = fixture();
  const a = await service.issue({ account });
  const b = await service.issue({ account });
  assert.notEqual(a.nonce, b.nonce);
  assert.deepEqual(JSON.parse(a.message), ["whydrs-duna:wallet-sign-in:v1", origin, account, a.nonce, 60]);
  assert.equal(await service.verify(proof(a)), true);
  assert.equal(await service.verify(proof(a)), false);
});

test("rejects other origins, accounts, and malformed or wrong signatures without spending a proof", async () => {
  const { service, options } = fixture();
  const a = await service.issue({ account });
  const other = Keypair.random();
  const foreign = createWalletChallengeService({ ...options, origin: "https://foreign.example" });
  assert.equal(await foreign.verify(proof(a)), false);
  assert.equal(await service.verify({ ...proof(a), account: other.publicKey() }), false);
  assert.equal(await service.verify(proof(a, other)), false);
  assert.equal(await service.verify(proof(a, key, a.message.replace("wallet-sign-in", "withdraw"))), false);
  assert.equal(await service.verify({ ...proof(a), signature: Buffer.alloc(63) }), false);
  assert.equal(await service.verify(proof(a)), true);
});

test("rejects a signed proof at its expiration and during an expiry race", async () => {
  const { service, options, tick } = fixture();
  const a = await service.issue({ account });
  const consume = options.store.consume;
  options.store.consume = async (...args) => { tick(); return consume(...args); };
  assert.equal(await service.verify(proof(a)), false);
  assert.equal(await service.verify(proof(a)), false);
});

test("concurrent verification of one challenge succeeds only once", async () => {
  const { service } = fixture();
  const a = await service.issue({ account });
  const results = await Promise.all(Array.from({ length: 8 }, () => service.verify(proof(a))));
  assert.equal(results.filter(Boolean).length, 1);
});

test("rejects noncanonical origins and invalid accounts", async () => {
  const { service, options } = fixture();
  assert.throws(() => createWalletChallengeService({ ...options, origin: `${origin}/` }), TypeError);
  assert.throws(() => createWalletChallengeService({ ...options, origin: "http://duna.example" }), TypeError);
  await assert.rejects(service.issue({ account: "not-a-public-key" }), TypeError);
});
