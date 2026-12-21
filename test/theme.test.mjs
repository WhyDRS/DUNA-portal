import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
import { demoRecords, detailPage, governanceHome, homePage } from "../src/pages.mjs";

const source = readFileSync(new URL("../src/theme.js", import.meta.url), "utf8");
const key = "whydrs-duna-theme";

function mount(storage) {
  const dataset = {};
  const label = { hidden: true };
  const scriptEvents = {};
  const controlEvents = {};
  const select = {
    value: "",
    closest: () => label,
    addEventListener: (type, listener) => { controlEvents[type] = listener; },
  };
  const document = {
    documentElement: { dataset },
    getElementById: (id) => id === "portal-theme" ? select : null,
    addEventListener: (type, listener) => { scriptEvents[type] = listener; },
  };
  runInNewContext(source, { document, localStorage: storage });
  return {
    dataset, select, label,
    ready: () => scriptEvents.DOMContentLoaded(),
    choose(value) {
      select.value = value;
      controlEvents.change();
    },
  };
}

test("a saved theme applies before rendering and System clears the override", () => {
  const values = new Map([[key, "dark"]]);
  const storage = {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  const handoff = mount(storage);
  assert.equal(handoff.dataset.theme, "dark");
  assert.equal(handoff.label.hidden, true);
  handoff.ready();
  assert.equal(handoff.select.value, "dark");
  assert.equal(handoff.label.hidden, false);
  handoff.choose("light");
  assert.equal(mount(storage).dataset.theme, "light");
  handoff.choose("system");
  assert.equal(handoff.dataset.theme, undefined);
  assert.equal(values.has(key), false);
});

test("storage rejection or an invalid preference falls back without breaking the control", () => {
  const restricted = () => { throw new Error("unavailable"); };
  for (const getItem of [restricted, () => "<invalid>"]) {
    const page = mount({ getItem, setItem: restricted, removeItem: restricted });
    page.ready();
    assert.equal(page.select.value, "system");
    assert.equal(page.dataset.theme, undefined);
    page.choose("dark");
    assert.equal(page.dataset.theme, "dark");
    page.choose("system");
    assert.equal(page.dataset.theme, undefined);
  }
});

test("demo and ledger templates use the same prepaint script and labeled control", () => {
  const snapshot = { network: "testnet", ledger: 1, contract: "fixture", projectKey: "fixture", observedAt: Date.UTC(2026, 0, 1), proposals: [] };
  for (const html of [homePage(demoRecords), detailPage(demoRecords[0]), governanceHome(snapshot)]) {
    assert.match(html, /<script src="\/theme\.js"><\/script><link rel="stylesheet"/);
    assert.match(html, /<label class="theme-control" hidden>Theme <select id="portal-theme">/);
  }
});
