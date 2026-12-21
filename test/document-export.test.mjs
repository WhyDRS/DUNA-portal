import assert from "node:assert/strict";
import test from "node:test";
import {exportMemberDocuments} from "../src/document-export.mjs";

const award = {id: "award-1", kind: "award", date: "2024-02-29", memberId: "own",
  asset: {code: "XLM", issuer: null, secret: "secret-seed"}, amount: "0.0000001",
  valuation: {verified: true, currency: "USD", amount: "0.00000000000001"}, accessToken: "token-value"};
const claim = {...award, id: "claim-1", kind: "claim"};
const base = {auth: {authenticated: true, memberId: "own", sessionToken: "auth-secret"},
  memberId: "own", records: [award, {...award, memberId: "other", id: "private", valuation: null}, claim], format: "json"};

test("exports only own awards and claims with precise values and excludes auth and record extras", () => {
  const out = exportMemberDocuments(base);
  const parsed = JSON.parse(out.body);
  assert.deepEqual(parsed.entries.map(row => row.id), ["award-1", "claim-1"]);
  assert.equal(parsed.entries[0].amount, "0.0000001");
  assert.equal(parsed.entries[0].valuationAmount, "0.00000000000001");
  assert.doesNotMatch(out.body, /secret|token-value|private|memberId/);
  assert.equal(out.filename, "duna-award-and-claim-history.json");
});

test("denies missing auth and cross-member export before handling records", () => {
  for (const auth of [undefined, {authenticated: false, memberId: "own"}, {authenticated: true, memberId: "other"}]) {
    assert.throws(() => exportMemberDocuments({...base, auth}), /authorization/);
  }
});

test("unknown or invalid own valuations prevent an export", () => {
  for (const valuation of [null, {...award.valuation, verified: false}, {...award.valuation, amount: 0.1},
    {...award.valuation, amount: "1e2"}, {...award.valuation, amount: "-1"}]) {
    assert.throws(() => exportMemberDocuments({...base, records: [{...award, valuation}]}), /valuation/);
  }
  assert.throws(() => exportMemberDocuments({...base, records: [{...award, date: "2025-02-29"}]}), /record date/);
});

test("CSV escapes commas/quotes and formula prefixes, including normalized fullwidth characters", () => {
  const records = ['=SUM(1,2)', '+cmd', '-2', '＠cmd', 'x,"y"'].map(id => ({...award, id}));
  const {body} = exportMemberDocuments({...base, records, format: "csv"});
  for (const prefix of ['"\'=SUM(1,2)"', '"\'+cmd"', '"\'-2"', '"\'＠cmd"', '"x,""y"""']) {
    assert.ok(body.includes(prefix), prefix);
  }
  assert.ok(body.endsWith("\r\n"));
  assert.throws(() => exportMemberDocuments({...base, records: [{...award, id: "\t=1"}], format: "csv"}), /record ID/);
});

test("JSON reference labels and thresholds are optional, configurable, and explicitly projected", () => {
  assert.equal(JSON.parse(exportMemberDocuments(base).body).referenceMetadata, undefined);
  const configuration = {referenceEntries: [{label: "Example only",
    threshold: {currency: "USD", amount: "1.25", secret: "do-not-export"}}]};
  const out = JSON.parse(exportMemberDocuments({...base, configuration}).body);
  assert.deepEqual(out.referenceMetadata, {referenceEntries: [{label: "Example only",
    threshold: {currency: "USD", amount: "1.25"}}]});
  assert.throws(() => exportMemberDocuments({...base, format: "pdf"}), /format/);
});
