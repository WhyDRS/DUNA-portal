// Offline policy only. Pass evidence from authoritative records/verifiers, never
// directly from HTTP request bodies or browser state. This does not verify OAuth,
// wallet signatures, challenge freshness, or valuations, or authorize a release.
const independentCap = 2_000_000_000n; // $200 at seven decimal places.

function canonicalId(value) {
  return typeof value === "string" && value.length <= 256 &&
    value.length > 0 && value.trim() === value;
}

function identityKey(profile) {
  if (typeof profile?.provider !== "string" ||
      !/^[a-z][a-z0-9-]{0,31}$/.test(profile.provider) ||
      !canonicalId(profile.subject)) return null;
  return JSON.stringify([profile.provider, profile.subject]);
}

function usdUnits(valuation) {
  const {currency, amount, verified} = valuation ?? {};
  if (verified !== true || currency !== "USD" || typeof amount !== "string" ||
      !/^(0|[1-9][0-9]{0,29})(\.[0-9]{1,7})?$/.test(amount) ||
      amount.trim() !== amount) return null;
  const [whole, fraction = ""] = amount.split(".");
  const value = BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"));
  return value > 0n ? value : null;
}

function denied(reason) {
  return {eligible: false, reason};
}

// Profiles must already be assigned to the award as an explicit independent
// list or an intentional aggregate. No inference from profile names or URLs.
export function evaluateClaimEligibility({award, member, socialProofs, walletProof} = {}) {
  if (!canonicalId(award?.id) || !["independent", "aggregate"].includes(award?.identityPolicy) ||
      !Array.isArray(award.profiles) || !award.profiles.length) return denied("unknown-award-policy");

  const listed = new Set();
  for (const profile of award.profiles) {
    const key = identityKey(profile);
    if (key === null || listed.has(key)) return denied("invalid-award-profiles");
    listed.add(key);
  }

  const value = usdUnits(award.valuation);
  if (value === null) return denied("unknown-valuation");
  if (award.identityPolicy === "independent" && value > independentCap) {
    return denied("independent-award-above-limit");
  }

  if (!canonicalId(member?.id)) return denied("invalid-member");
  if (!Array.isArray(socialProofs)) return denied("missing-social-proof");
  const matched = new Set();
  for (const proof of socialProofs) {
    const key = identityKey(proof);
    if (!listed.has(key) || proof.verified !== true ||
        proof.awardId !== award.id || proof.memberId !== member.id) {
      return denied("invalid-social-proof");
    }
    matched.add(key);
  }

  const required = award.identityPolicy === "aggregate" ? Math.floor(listed.size / 2) + 1 : 1;
  if (matched.size < required) return denied("insufficient-social-proof");

  // The signature verifier must emit this bound proof only after checking a
  // fresh one-time challenge for the registered wallet. Address-shaped text
  // and successful social authentication are not wallet-control evidence.
  if (typeof member.wallet !== "string" || member.wallet.length !== 56 || !/^G[A-Z2-7]{55}$/.test(member.wallet) ||
      walletProof?.verified !== true || walletProof?.purpose !== "award-claim" ||
      walletProof?.wallet !== member.wallet || walletProof?.memberId !== member.id ||
      walletProof?.awardId !== award.id) return denied("missing-wallet-proof");

  return {eligible: true, reason: "proof-requirements-met"};
}
