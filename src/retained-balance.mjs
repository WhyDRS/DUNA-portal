// The host must supply an authenticated member and authoritative balance,
// recipient, catalog, and clock records. Client input is only the request.
export const assetChangeIntervalMs = 39 * 24 * 60 * 60 * 1000;
const maximumContractUnits = (1n << 127n) - 1n;

function id(value, label) {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9:._-]{0,254}$/.test(value)) {
    throw new Error("Invalid " + label);
  }
  return value;
}

function timestamp(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid " + label);
  return value;
}

function units(value, label) {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]{0,38})$/.test(value)) {
    throw new Error("Invalid " + label + ": expected a canonical integer string of atomic units");
  }
  const amount = BigInt(value);
  if (amount > maximumContractUnits) throw new Error("Invalid " + label + ": outside the i128 range");
  return amount;
}

function scopedBalance(authorizedMemberId, balance) {
  const memberId = id(authorizedMemberId, "authorized member");
  if (!balance || balance.memberId !== memberId) throw new Error("Balance is outside the authorized member scope");
  return { memberId, assetId: id(balance.assetId, "retained asset") };
}

export function assessAssetChange({ authorizedMemberId, balance, requestedAssetId, approvedAssetIds, nowMs } = {}) {
  const { memberId, assetId } = scopedBalance(authorizedMemberId, balance);
  const target = id(requestedAssetId, "requested asset");
  const now = timestamp(nowMs, "clock");
  if (!Array.isArray(approvedAssetIds) || !approvedAssetIds.length) throw new Error("No approved asset catalog is configured");
  const approved = approvedAssetIds.map(value => id(value, "approved asset"));
  if (new Set(approved).size !== approved.length) throw new Error("Duplicate approved asset ID");
  if (!approved.includes(target)) throw new Error("Requested asset is not approved");
  if (target === assetId) throw new Error("Requested asset is already selected");
  // Null is an explicit authoritative record of no prior member selection.
  let nextEligibleAtMs = null;
  if (balance.lastAssetChoiceAtMs !== null) {
    const last = timestamp(balance.lastAssetChoiceAtMs, "last asset choice");
    if (last > now) throw new Error("Last asset choice is in the future");
    nextEligibleAtMs = timestamp(last + assetChangeIntervalMs, "next eligible asset choice");
  }
  return {
    memberId, currentAssetId: assetId, requestedAssetId: target,
    eligible: nextEligibleAtMs === null || now >= nextEligibleAtMs,
    nextEligibleAtMs
  };
}

export function describeMemberValuation({ authorizedMemberId, balance, valuation } = {}) {
  const { memberId, assetId } = scopedBalance(authorizedMemberId, balance);
  if (!valuation || valuation.memberId !== memberId || valuation.assetId !== assetId) {
    throw new Error("Valuation does not match the member and retained asset");
  }
  const quoteAssetId = id(valuation.quoteAssetId, "valuation quote asset");
  const current = units(valuation.currentValueUnits, "current value");
  const basis = units(valuation.referenceBasisUnits, "reference basis");
  return {
    memberId, assetId, quoteAssetId,
    asOfMs: timestamp(valuation.asOfMs, "valuation time"),
    currentValueUnits: String(current), referenceBasisUnits: String(basis),
    gainOrLossUnits: String(current - basis)
  };
}

export function assessMemberGrant({ authorizedMemberId, balance, recipient, request } = {}) {
  const { memberId, assetId } = scopedBalance(authorizedMemberId, balance);
  const recipientId = id(request?.recipientId, "requested recipient");
  const kind = request?.recipientKind;
  if (!["member", "external"].includes(kind) || !recipient ||
      recipient.id !== recipientId || recipient.kind !== kind) {
    throw new Error("Recipient does not match the authorized recipient record");
  }
  if (kind === "member") {
    if (recipientId === memberId) throw new Error("A member grant must go to another person");
  } else if (recipient.linkedMemberId !== null &&
      id(recipient.linkedMemberId, "external recipient member link") === memberId) {
    throw new Error("A member grant must go to another person");
  }
  if (request.assetId !== assetId) throw new Error("Grant asset does not match the member's retained asset");
  if (typeof request.reason !== "string" || !request.reason.trim() || request.reason.length > 4096) {
    throw new Error("A grant requires a reason describing the completed contribution");
  }
  const retained = units(balance.retainedUnits, "retained balance");
  const reserved = units(balance.reservedUnits, "reserved balance");
  if (reserved > retained) throw new Error("Reserved balance exceeds the retained balance");
  const available = retained - reserved;
  const amount = units(request.amountUnits, "grant amount");
  if (amount === 0n) throw new Error("Grant amount must be positive");
  if (amount > available) throw new Error("Grant exceeds the member's available retained balance");
  return {
    kind: "member-funded", state: "draft", memberId, assetId, recipientId, recipientKind: kind,
    amountUnits: String(amount), availableBeforeUnits: String(available),
    availableAfterIfExecutedUnits: String(available - amount), reason: request.reason.trim()
  };
}
