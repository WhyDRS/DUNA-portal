import { test } from "node:test";
import assert from "node:assert/strict";
import { demoRecords, detailPage, homePage, memberDirectory, memberDetail, governanceHome } from "../src/pages.mjs";
import { demoMembers, directoryRecords, memberPath } from "../src/member-directory.mjs";

test("sample profiles link by validated public key, not display name", () => {
  const members = directoryRecords(demoMembers, demoRecords);
  const directory = memberDirectory(members);
  assert.match(homePage(demoRecords), /href="\/members\//);
  for (const member of members) {
    assert.ok(directory.includes(memberPath(member)));
    const profile = memberDetail(member);
    assert.ok(profile.includes(member.publicKey));
    assert.match(profile, /not a verified account or payment destination/);
    for (const record of member.contributions) assert.ok(detailPage(record, { member }).includes(memberPath(member)));
  }
});

test("reject malformed keys, duplicate members, and unrelated contributions", () => {
  assert.throws(() => memberPath({ publicKey: "../bad" }), /Invalid member public key/);
  assert.throws(() => directoryRecords([demoMembers[0], demoMembers[0]], demoRecords), /Invalid demo member/);
  assert.throws(() => directoryRecords([{...demoMembers[0], recordIds: ["member-handbook"]}], demoRecords), /Mismatched/);
});

test("public projection limits fields and escapes untrusted display values", () => {
  const [member] = directoryRecords([{...demoMembers[0], name: "<unsafe>", bio: "<script>bad</script>",
    recordIds: [], privateNote: "do not publish"}], demoRecords);
  const html = memberDetail(member);
  assert.match(html, /&lt;unsafe&gt;/);
  assert.match(html, /&lt;script&gt;bad/);
  assert.doesNotMatch(html, /<script>bad|do not publish/);
});

test("Tansu governance does not link the synthetic member directory", () => {
  const html = governanceHome({ network: "testnet", latestLedger: 1, observedAt: 0, contract: "fixture", projectKey: "fixture", proposals: [] });
  assert.doesNotMatch(html, /href="\/members\//);
});
