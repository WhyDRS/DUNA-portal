import assert from "node:assert/strict";
import test from "node:test";
import { StrKey } from "@stellar/stellar-sdk";
import { mailboxEligibility } from "../src/mailbox-eligibility.mjs";

const memberKey = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 1));
const otherKey = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 2));
const now = 1_800_000;
const policy = { source: "fixture-ledger", minimumUnits: "9007199254740993", maxSnapshotAgeMs: 60_000 };
const session = { memberKey, walletVerified: true, expiresAt: now + 1000 };
const snapshot = { memberKey, source: policy.source, observedAt: now - 60_000, votingPowerUnits: policy.minimumUnits };
const status = replacements => mailboxEligibility({ session, policy, snapshot, now, ...replacements }).status;

test("does not enable the benefit without a deployment policy", () => {
  assert.equal(status({ policy: undefined }), "not-configured");
});
test("compares integer voting power exactly, including the threshold boundary", () => {
  assert.equal(status(), "eligible");
  assert.equal(status({ snapshot: { ...snapshot, votingPowerUnits: "9007199254740992" } }), "below-threshold");
  assert.equal(status({ snapshot: { ...snapshot, votingPowerUnits: "9007199254740994" } }), "eligible");
});
test("requires a valid, current wallet-authenticated member session", () => {
  for (const candidate of [null, { ...session, walletVerified: false },
    { ...session, expiresAt: now }, { ...session, memberKey: "invalid-key" }]) {
    assert.equal(status({ session: candidate }), "wallet-sign-in-required");
  }
});
test("does not use another wallet's voting power or another authority", () => {
  assert.equal(status({ snapshot: { ...snapshot, memberKey: otherKey } }), "voting-power-unavailable");
  assert.equal(status({ snapshot: { ...snapshot, source: "other-source" } }), "voting-power-unavailable");
});
test("rejects unavailable, stale, future, and malformed voting power", () => {
  for (const candidate of [null, { ...snapshot, observedAt: now - 60_001 },
    { ...snapshot, observedAt: now + 1 }, { ...snapshot, votingPowerUnits: 10 },
    { ...snapshot, votingPowerUnits: "10.5" }, { ...snapshot, votingPowerUnits: "-1" }]) {
    assert.equal(status({ snapshot: candidate }), "voting-power-unavailable");
  }
});
test("invalid deployment policy cannot grant eligibility", () => {
  for (const patch of [{ minimumUnits: "0" }, { minimumUnits: "1e3" }, { maxSnapshotAgeMs: Infinity }, { source: "" }]) {
    assert.throws(() => status({ policy: { ...policy, ...patch } }), /configuration/);
  }
});
