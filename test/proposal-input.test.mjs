import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import { MAX_ATTACHMENT_BYTES, renderProposalText, validateProposalDraft } from "../src/proposal-input.mjs";

const account = Keypair.random().publicKey();
const context = Symbol();
const fixture = () => ({
  input: {
    title: "Fund the completed archive", body: "## Timeline\n- Shipped the archive", format: "markdown",
    completedWork: "Built and published the archive.", discussion: "https://discord.com/channels/123456789012345678/123456789012345679",
    amount: "12.50", asset: "award-token", recipient: { kind: "member", account }, attachmentIds: ["archive"],
  },
  services: {
    authenticatedMember: async (req) => req === context ? account : null,
    isRegisteredMember: async (key) => key === account,
    approvedAssetDecimals: async (asset) => asset === "award-token" ? 7 : null,
    resolveAttachment: async (id, proposer) => id === "archive" && proposer === account
      ? { url: "https://files.example/archive", bytes: MAX_ATTACHMENT_BYTES }
      : null,
  },
});

test("binds the authenticated member and trusted attachment metadata", async () => {
  const { input, services } = fixture();
  const result = await validateProposalDraft({ ...input, proposer: "false actor" }, context, services);
  assert.equal(result.proposer, account);
  assert.equal(result.attachments[0].bytes, MAX_ATTACHMENT_BYTES);
  assert.match(result.bodyHtml, /<h2>Timeline<\/h2>\n<ul><li>Shipped the archive<\/li><\/ul>/);
  await assert.rejects(validateProposalDraft({ ...input, proposer: account }, {}, services), /Authenticated/);
});

test("restricted Markdown escapes raw HTML, disables images and unsafe URL schemes", () => {
  const html = renderProposalText('<script>alert(1)</script> [x](javascript:boom) ![image](https://x.example/i) [cite](https://x.example/?x="a")', "markdown");
  assert.doesNotMatch(html, /<script|<img|href="javascript:/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /href="https:\/\/x.example\/\?x=%22a%22"/);
  assert.equal(renderProposalText("<x>\n&y", "plain"), "<p>&lt;x&gt;<br>&amp;y</p>");
});

test("rejects unsupported assets, invalid amounts, inaccessible attachments, and impostor discussions", async () => {
  const { input, services } = fixture();
  for (const amount of ["0.00", "-2", "2e4", "0.00000001", 10, "01", "1\n"]) {
    await assert.rejects(validateProposalDraft({ ...input, amount }, context, services), /amount/);
  }
  await assert.rejects(validateProposalDraft({ ...input, asset: "spoof" }, context, services), /asset/);
  await assert.rejects(validateProposalDraft({ ...input, completedWork: " " }, context, services), /completed work/);
  await assert.rejects(validateProposalDraft({ ...input, attachmentIds: ["mine"] }, context, services), /Attachment/);
  await assert.rejects(validateProposalDraft({ ...input, discussion: input.discussion.replace("discord.com", "discord.com.example") }, context, services), /Discord/);
  services.resolveAttachment = async () => ({ bytes: MAX_ATTACHMENT_BYTES + 1, url: "https://files.example" });
  await assert.rejects(validateProposalDraft(input, context, services), /Attachment/);
  services.resolveAttachment = async () => ({ bytes: 10, url: "http://files.example" });
  await assert.rejects(validateProposalDraft(input, context, services), /HTTPS/);
});

test("canonicalizes external profiles without treating them as identity proofs", async () => {
  const { input, services } = fixture();
  const p = { provider: "x", url: "https://twitter.com/Example" };
  const recipient = { kind: "external", profiles: [p] };
  const result = await validateProposalDraft({ ...input, recipient }, context, services);
  assert.deepEqual(result.recipient.profiles, [{ provider: "x", url: "https://x.com/example" }]);
  recipient.profiles.push({ ...p, url: "https://x.com/example" });
  await assert.rejects(validateProposalDraft({ ...input, recipient }, context, services), /Duplicate/);
  recipient.profiles = [{ provider: "github", url: "https://x.com/example" }];
  await assert.rejects(validateProposalDraft({ ...input, recipient }, context, services), /profile/);
});
