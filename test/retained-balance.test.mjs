import test from "node:test";
import assert from "node:assert/strict";
import { assessAssetChange, assessMemberGrant, assetChangeIntervalMs, describeMemberValuation } from "../src/retained-balance.mjs";

const balance = {
  memberId: "member-a", assetId: "USDC:issuer-a", lastAssetChoiceAtMs: Date.UTC(2026, 0, 1),
  retainedUnits: "900719925474099307", reservedUnits: "100000000000000004"
};
const switchRequest = {
  authorizedMemberId: "member-a", balance, approvedAssetIds: ["USDC:issuer-a", "TREASURY:issuer-b"],
  requestedAssetId: "TREASURY:issuer-b", nowMs: Date.UTC(2026, 1, 9)
};
const grant = {
  authorizedMemberId: "member-a", balance,
  recipient: { id: "member-b", kind: "member" },
  request: {
    recipientId: "member-b", recipientKind: "member", assetId: balance.assetId,
    amountUnits: "800719925474099303", reason: "Recognize an already completed community archive."
  }
};

test("the 39-day asset selection window has an exact UTC boundary", () => {
  assert.equal(switchRequest.nowMs - balance.lastAssetChoiceAtMs, assetChangeIntervalMs);
  assert.equal(assessAssetChange({ ...switchRequest, nowMs: switchRequest.nowMs - 1 }).eligible, false);
  assert.deepEqual(assessAssetChange(switchRequest), {
    memberId: "member-a", currentAssetId: balance.assetId, requestedAssetId: "TREASURY:issuer-b",
    eligible: true, nextEligibleAtMs: switchRequest.nowMs
  });
  const first = assessAssetChange({ ...switchRequest, balance: { ...balance, lastAssetChoiceAtMs: null } });
  assert.equal(first.eligible, true);
  assert.equal(first.nextEligibleAtMs, null);
});

test("asset choice fails closed without scoped membership, approval, and explicit timing", () => {
  const reject = (changes, pattern) => assert.throws(() => assessAssetChange({ ...switchRequest, ...changes }), pattern);
  reject({ authorizedMemberId: "member-b" }, /member scope/);
  reject({ requestedAssetId: "TREASURY:lookalike" }, /not approved/);
  reject({ requestedAssetId: balance.assetId }, /already selected/);
  reject({ approvedAssetIds: [] }, /approved asset catalog/);
  reject({ approvedAssetIds: ["TREASURY:issuer-b", "TREASURY:issuer-b"] }, /Duplicate/);
  reject({ nowMs: undefined }, /Invalid clock/);
  reject({ nowMs: balance.lastAssetChoiceAtMs - 1 }, /future/);
  reject({ balance: { ...balance, lastAssetChoiceAtMs: undefined } }, /Invalid last asset choice/);
});

test("gain or loss compares exact amounts in a single member's quote asset", () => {
  const valuation = {
    memberId: "member-a", assetId: balance.assetId, quoteAssetId: "USD:reference", asOfMs: 1000,
    currentValueUnits: "900719925474099301", referenceBasisUnits: "900719925474099307"
  };
  const input = { authorizedMemberId: "member-a", balance, valuation };
  assert.equal(describeMemberValuation(input).gainOrLossUnits, "-6");
  assert.equal(describeMemberValuation({
    ...input, valuation: { ...valuation, currentValueUnits: "900719925474099309" }
  }).gainOrLossUnits, "2");
  assert.throws(() => describeMemberValuation({ ...input, valuation: { ...valuation, memberId: "member-b" } }), /does not match/);
  assert.throws(() => describeMemberValuation({ ...input, valuation: { ...valuation, assetId: "asset-other" } }), /does not match/);
  assert.throws(() => describeMemberValuation({ ...input, valuation: { ...valuation, quoteAssetId: undefined } }), /quote asset/);
});

test("grants use only the donor's available retained balance and have no settlement effect", () => {
  const draft = assessMemberGrant(grant);
  assert.equal(draft.kind, "member-funded");
  assert.equal(draft.state, "draft");
  assert.equal(draft.availableAfterIfExecutedUnits, "0");
  assert.equal(draft.availableBeforeUnits, grant.request.amountUnits);
  assert.equal(balance.retainedUnits, "900719925474099307");
  assert.throws(() => assessMemberGrant({
    ...grant, request: { ...grant.request, amountUnits: "800719925474099304" }
  }), /exceeds the member/);
  assert.throws(() => assessMemberGrant({ ...grant, authorizedMemberId: "member-b" }), /member scope/);
  assert.throws(() => assessMemberGrant({
    ...grant, balance: { ...balance, reservedUnits: undefined }
  }), /reserved balance/);
  assert.throws(() => assessMemberGrant({
    ...grant, balance: { ...balance, reservedUnits: "900719925474099308" }
  }), /Reserved balance exceeds/);
});

test("grant input is bounded, positive, exact, and tied to the resolved identity and asset", () => {
  const withRequest = changes => assessMemberGrant({ ...grant, request: { ...grant.request, ...changes } });
  for (const amountUnits of ["0", " 1", "-3", "1.5", "1e2", "01", "1\n",
    "170141183460469231731687303715884105728", 1, undefined]) {
    assert.throws(() => withRequest({ amountUnits }), /grant amount/i);
  }
  assert.throws(() => withRequest({ assetId: "USDC:lookalike" }), /Grant asset/);
  assert.throws(() => withRequest({ recipientId: "member-unresolved" }), /recipient record/);
  assert.throws(() => withRequest({ recipientKind: "external" }), /recipient record/);
  assert.throws(() => withRequest({ reason: "  " }), /requires a reason/);
  assert.throws(() => assessMemberGrant({
    ...grant, recipient: { kind: "member", id: "member-a" },
    request: { ...grant.request, recipientId: "member-a" }
  }), /another person/);

  const external = {
    ...grant, recipient: { kind: "external", id: "external-collector", linkedMemberId: null },
    request: { ...grant.request, recipientKind: "external", recipientId: "external-collector" }
  };
  assert.equal(assessMemberGrant(external).recipientKind, "external");
  assert.throws(() => assessMemberGrant({
    ...external, recipient: { ...external.recipient, linkedMemberId: "member-a" }
  }), /another person/);
  assert.throws(() => assessMemberGrant({
    ...external, recipient: { ...external.recipient, linkedMemberId: undefined }
  }), /external recipient member link/);
});
