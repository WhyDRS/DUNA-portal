const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = value => String(value).replace(/[&<>"']/g, char => replacements[char]);

export const demoRecords = [
  { id: "archive-index", state: "passed", title: "Index the community archive", recipient: "Example member A", amount: "125",
    rationale: "Recognize completed work that made community records easier to find and cite.", yes: 8, no: 1, abstain: 1 },
  { id: "member-handbook", state: "voting", title: "Revise the member handbook", recipient: "Example member B", amount: "80",
    rationale: "Recognize a completed handbook revision that consolidated frequently asked questions.", yes: 4, no: 1, abstain: 0 }
];

export function recordPath(record) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.id)) throw new Error("Invalid record ID");
  if (record.state !== "passed" && record.state !== "voting") throw new Error("Invalid vote state");
  return `/${record.state === "passed" ? "awards" : "proposals"}/${record.id}/`;
}

function shell(title, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · WhyDRS DUNA</title><link rel="stylesheet" href="/style.css"></head>
<body><a class="skip" href="#content">Skip to content</a><header><a href="/">WhyDRS <small>DUNA</small></a>
<nav aria-label="Portal"><a href="/#voting">Open votes</a><a href="/#awards">Awards</a></nav></header>
<main id="content">${body}</main><footer>WhyDRS DUNA · Preview with synthetic records</footer></body></html>`;
}

function badge(record) {
  return record.state === "passed" ? '<span class="badge passed">Passed award</span>' : '<span class="badge voting">Vote in progress</span>';
}

export function homePage(records) {
  const groups = [["voting", "Votes in progress"], ["passed", "Completed awards"]];
  const sections = groups.map(([state, label]) => `<section id="${state === "passed" ? "awards" : state}"><h2>${label}</h2>
<ul class="grid">${records.filter(r => r.state === state).map(r => `<li class="card">${badge(r)}
<h3><a href="${recordPath(r)}">${esc(r.title)}</a></h3><p>${esc(r.recipient)}</p><p class="amount">${esc(r.amount)} USDC</p></li>`).join("")}</ul></section>`);
  return shell("Awards and votes", `<section class="hero"><p class="eyebrow">Community record</p>
<h1>Recognize work already done.</h1><p>See what members proposed, how votes are progressing, and which completed contributions earned retroactive awards.</p>
<p class="notice">Preview only: these are sample records, not real votes or allocations.</p></section>
${sections.join("")}<section class="card about"><h2>How claiming will work</h2><p>Recipients will verify a linked public identity, then separately prove control of their receiving wallet. Signup and claiming are not enabled in this preview.</p></section>`);
}

export function detailPage(record) {
  recordPath(record);
  const passed = record.state === "passed";
  const counts = [["yes", "Yes"], ["no", "No"], ["abstain", "Abstain"]].map(([key, label]) => {
    if (!Number.isSafeInteger(record[key]) || record[key] < 0) throw new Error("Invalid vote count");
    return `<dt>${label}</dt><dd>${record[key]}</dd>`;
  });
  return shell(record.title, `<article><a href="/#${passed ? "awards" : "voting"}">← Back to ${passed ? "awards" : "open votes"}</a>
<p>${badge(record)}</p><h1>${esc(record.title)}</h1><p class="notice">Synthetic example. No real vote or award is recorded here.</p>
<div class="grid"><section class="card"><h2>Recipient</h2><p>${esc(record.recipient)}</p><p class="amount">${esc(record.amount)} USDC</p>
<p>${passed ? "Example awarded amount" : "Requested amount"}</p></section><section class="card">
<h2>${passed ? "Final vote" : "Current vote"}</h2><dl>${counts.join("")}</dl></section></div>
<section class="card about"><h2>Proposal rationale</h2><p>${esc(record.rationale)}</p></section>
<p>${passed ? "Claiming is not enabled in this preview." : "No award has been approved."}</p></article>`);
}
