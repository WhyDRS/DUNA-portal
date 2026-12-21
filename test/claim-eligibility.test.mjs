import assert from "node:assert/strict";
import test from "node:test";
import {evaluateClaimEligibility} from "../src/claim-eligibility.mjs";

const profiles = [
  {provider: "github", subject: "123"},
  {provider: "discord", subject: "456"},
  {provider: "x", subject: "789"},
  {provider: "github", subject: "333"},
];
const member = {id: "member", wallet: "G" + "A".repeat(55)};
const award = {id: "award", identityPolicy: "independent", profiles,
  valuation: {currency: "USD", amount: "200.0000000", verified: true}};
const proof = profile => ({...profile, verified: true, awardId: award.id, memberId: member.id});
const walletProof = {verified: true, purpose: "award-claim", awardId: award.id, memberId: member.id, wallet: member.wallet};
const initial = {award, member, socialProofs: [proof(profiles[0])], walletProof};
const reason = change => evaluateClaimEligibility({...initial, ...change}).reason;
const amount = value => ({...award, valuation: {...award.valuation, amount: value}});

test("one verified exact profile is enough at the inclusive independent threshold", () => {
  assert.deepEqual(evaluateClaimEligibility(initial), {eligible: true, reason: "proof-requirements-met"});
  assert.equal(reason({award: amount("200.0000001")}), "independent-award-above-limit");
  assert.equal(reason({award: amount("199.9999999")}), "proof-requirements-met");
});

test("does not assume unit parity or use unknown, unverified, floating, or overprecise valuation", () => {
  for (const award of [amount("200.00000001"), amount(200), amount("0"), amount("2e2"), amount("200\n"),
    {...initial.award, valuation: {currency: "USDC", amount: "1", verified: true}},
    {...initial.award, valuation: {currency: "USD", amount: "1"}},
    {...initial.award, identityPolicy: "aggregate", valuation: null}]) {
    assert.equal(reason({award}), "unknown-valuation");
  }
});

test("intentional aggregate counts strict majority of distinct listed profiles without a cap", () => {
  const aggregate = {...amount("500"), identityPolicy: "aggregate"};
  assert.equal(reason({award: aggregate, socialProofs: [0, 1, 1].map(i => proof(profiles[i]))}),
    "insufficient-social-proof");
  assert.equal(reason({award: aggregate, socialProofs: [0, 1, 2].map(i => proof(profiles[i]))}),
    "proof-requirements-met");
  assert.equal(reason({award: {...aggregate, profiles: [profiles[0], profiles[0]]}}),
    "invalid-award-profiles");
});

test("rejects wrong provider, mismatched subject, unverified proof, and wrong award or member", () => {
  const valid = initial.socialProofs[0];
  for (const bad of [{...valid, provider: "x"}, {...valid, subject: "00123"}, {...valid, verified: false},
    {...valid, awardId: "other"}, {...valid, memberId: "other"}, null]) {
    assert.equal(reason({socialProofs: [valid, bad]}), "invalid-social-proof");
  }
  assert.equal(reason({socialProofs: []}), "insufficient-social-proof");
});

test("authenticating a social account is not wallet control; proof is separately bound", () => {
  for (const bad of [undefined, {...walletProof, verified: false}, {...walletProof, wallet: "G" + "B".repeat(55)},
    {...walletProof, awardId: "other"}, {...walletProof, memberId: "other"}, {...walletProof, purpose: "login"}]) {
    assert.equal(reason({walletProof: bad}), "missing-wallet-proof");
  }
});

test("does not guess identity intent from the number of linked profiles", () => {
  assert.equal(reason({award: {...award, identityPolicy: undefined}}), "unknown-award-policy");
});
