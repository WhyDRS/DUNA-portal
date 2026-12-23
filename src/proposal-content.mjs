// Accept the CIDv0 and lowercase CIDv1 shapes used by Tansu, not arbitrary URLs.
// This is a structural check, not a proof of the gateway's returned bytes.
export function proposalContentCid(value) {
  if (typeof value !== "string" || value.length > 128 || value.trim() !== value) return null;
  return /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|bafy[a-z2-7]{44,124})$/.test(value) ? value : null;
}

export function proposalContentUrl(value) {
  const cid = proposalContentCid(value);
  return cid ? `https://ipfs.filebase.io/ipfs/${cid}/proposal.md` : null;
}
