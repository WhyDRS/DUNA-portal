import { StrKey } from "@stellar/stellar-sdk";

const units = value => typeof value === "string" && /^(0|[1-9][0-9]{0,77})$/.test(value);
const epoch = value => Number.isSafeInteger(value) && value > 0;

/**
 * Evaluates a member benefit only. Call server-side with a verified member session,
 * deployment policy, and a snapshot from the configured voting-power authority.
 * Never populate those inputs from a browser request. Does not authorize mail login.
 */
export function mailboxEligibility({ session, policy, snapshot, now }) {
  if (policy == null) return { status: "not-configured" };
  if (!units(policy.minimumUnits) || policy.minimumUnits === "0" ||
      typeof policy.source !== "string" || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(policy.source) ||
      !epoch(policy.maxSnapshotAgeMs) || !epoch(now)) {
    throw new TypeError("Invalid mailbox eligibility configuration");
  }
  if (typeof session?.memberKey !== "string" || !StrKey.isValidEd25519PublicKey(session.memberKey) ||
      session.walletVerified !== true || !epoch(session.expiresAt) || session.expiresAt <= now) {
    return { status: "wallet-sign-in-required" };
  }
  if (snapshot?.memberKey !== session.memberKey || snapshot.source !== policy.source ||
      !units(snapshot.votingPowerUnits) || !epoch(snapshot.observedAt) ||
      snapshot.observedAt > now || now - snapshot.observedAt > policy.maxSnapshotAgeMs) {
    return { status: "voting-power-unavailable" };
  }
  return {
    status: BigInt(snapshot.votingPowerUnits) >= BigInt(policy.minimumUnits) ? "eligible" : "below-threshold"
  };
}
