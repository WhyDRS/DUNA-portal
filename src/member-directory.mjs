import { StrKey } from "@stellar/stellar-sdk";

// Public-key-shaped fixtures only; no seed, signing key, or live account lookup.
export const demoMembers = Object.freeze([
  { publicKey: StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 17)), name: "Example member A",
    bio: "Contributor to the sample community archive.", recordIds: ["archive-index"] },
  { publicKey: StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 34)), name: "Example member B",
    bio: "Contributor to the sample member handbook.", recordIds: ["member-handbook"] }
]);

export function memberPath(member) {
  if (typeof member?.publicKey !== "string" || !StrKey.isValidEd25519PublicKey(member.publicKey)) {
    throw new Error("Invalid member public key");
  }
  return `/members/${member.publicKey}/`;
}

export function directoryRecords(members, records) {
  const seenKeys = new Set();
  const seenRecords = new Set();
  return members.map(member => {
    memberPath(member);
    if (seenKeys.has(member.publicKey) || typeof member.name !== "string" || !member.name.trim() ||
        typeof member.bio !== "string" || !Array.isArray(member.recordIds)) throw new Error("Invalid demo member");
    seenKeys.add(member.publicKey);
    const contributions = member.recordIds.map(id => {
      const matches = records.filter(record => record.id === id);
      if (seenRecords.has(id) || matches.length !== 1 || matches[0].recipient !== member.name) {
        throw new Error("Mismatched or duplicate demo contribution");
      }
      seenRecords.add(id);
      return matches[0];
    });
    // Explicitly project only the fields used by the public sample pages.
    return { publicKey: member.publicKey, name: member.name, bio: member.bio, contributions };
  });
}
