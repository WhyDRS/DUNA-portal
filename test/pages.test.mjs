import test from "node:test";
import assert from "node:assert/strict";
import { demoRecords, recordPath, homePage, detailPage } from "../src/pages.mjs";

test("homepage links to both record kinds", () => {
  const html = homePage(demoRecords);
  for (const r of demoRecords) assert.ok(html.includes(`href="${recordPath(r)}"`));
  assert.match(html, /Preview only/);
});

test("detail pages distinguish votes from passed awards", () => {
  const [a, v] = demoRecords.map(detailPage);
  assert.match(a, /Final vote/);
  assert.match(a, /Claiming is not enabled/);
  assert.match(v, /Current vote/);
  assert.match(v, /No award has been approved/);
  assert.doesNotMatch(v, /Final vote|Example awarded amount/);
});

test("fixture rendering escapes content and rejects invalid paths, states, and counts", () => {
  const r = demoRecords[0];
  assert.doesNotMatch(detailPage({ ...r, title: "<img src=x>" }), /<img/);
  assert.throws(() => recordPath({ ...r, id: "../bad" }), /Invalid record ID/);
  assert.throws(() => recordPath({ ...r, state: "unknown" }), /Invalid vote state/);
  assert.throws(() => detailPage({ ...r, yes: -1 }), /Invalid vote count/);
});

test("recipient leads each detail, with complete proposal and linked sections", () => {
  for (const record of demoRecords) {
    const html = detailPage(record);
    assert.ok(html.includes(`<h1 id="recipient">${record.recipient}</h1>`));
    for (const anchor of ["proposal", "vote", "evidence", "claim-status"]) {
      assert.ok(html.includes(`href="#${anchor}"`));
      assert.ok(html.includes(`id="${anchor}"`));
    }
    for (const paragraph of record.proposal) assert.ok(html.includes(paragraph));
    assert.ok(html.includes(`href="/evidence/${record.attachment.file}"`));
    assert.ok(html.includes(`datetime="${record.timing.date}"`));
  }
  assert.match(detailPage(demoRecords[0]), /href="\/#claiming"/);
  assert.doesNotMatch(detailPage(demoRecords[1]), /href="\/#claiming"/);
});

test("proposal and identity labels are escaped and unsafe attachment destinations are omitted", () => {
  const html = detailPage({ ...demoRecords[0], recipient: 'Ada <unsafe>',
    proposal: ['<script>alert(1)</script>'], attachment: {file: '../secret.txt', label: 'unsafe'} });
  assert.match(html, /Ada &lt;unsafe&gt;/);
  assert.doesNotMatch(html, /<script>|href="[^"]*secret/);
  assert.match(html, /No attachments are published/);
});
