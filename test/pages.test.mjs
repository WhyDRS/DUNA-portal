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
