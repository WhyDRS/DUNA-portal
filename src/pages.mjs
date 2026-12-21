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

function shell(title, body, onchain = false) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · WhyDRS DUNA</title><link rel="stylesheet" href="/style.css"></head>
<body><a class="skip" href="#content">Skip to content</a><header><a href="/">WhyDRS <small>DUNA</small></a>
<nav aria-label="Portal">${onchain ? '<a href="/">Governance</a>' : '<a href="/#voting">Open votes</a><a href="/#awards">Awards</a>'}</nav></header>
<main id="content">${body}</main><footer>WhyDRS DUNA · ${onchain ? "Tansu ledger read" : "Preview with synthetic records"}</footer></body></html>`;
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

const tansuLabels = { Active: "Active", Approved: "Approved", Rejected: "Rejected", Cancelled: "Cancelled", Malicious: "Malicious", Vetoed: "Vetoed" };
export const governancePath = item => `/governance/${item.id}/`;
function votingWindow(snapshot, item) {
  if (item.status !== "Active") return null;
  return snapshot.observedAt >= item.deadline * 1000
    ? "Voting deadline passed when this page was built. The contract still reports Active."
    : "Voting deadline had not passed when this page was built.";
}
function votingWindowNote(snapshot, item) {
  const note = votingWindow(snapshot, item);
  return note ? `<p>${note}</p>` : "";
}

function evidence(snapshot) {
  return `<dl><dt>Network</dt><dd>${esc(snapshot.network)}</dd><dt>Ledger read</dt><dd>${esc(snapshot.latestLedger)}</dd><dt>Build observation (UTC)</dt><dd><time>${new Date(snapshot.observedAt).toISOString()}</time></dd></dl>
<p>Contract <code>${esc(snapshot.contract)}</code></p><p>Project key <code>${esc(snapshot.projectKey)}</code></p>`;
}

export function governanceHome(snapshot) {
  return shell("On-chain governance", `<section class="hero"><p class="eyebrow">Stellar · Tansu</p><h1>On-chain governance</h1>
<p>A build-time read of the configured project and proposal IDs. This is not a complete proposal history.</p></section>
<section><h2>Proposals</h2><ul class="grid">${snapshot.proposals.map(item => `<li class="card"><p>${tansuLabels[item.status]}</p>
<h3><a href="${governancePath(item)}">${esc(item.title)}</a></h3>${votingWindowNote(snapshot, item)}</li>`).join("")}</ul></section>
<section class="card about"><h2>Ledger provenance</h2>${evidence(snapshot)}</section>`, true);
}

export function governanceDetail(snapshot, item) {
  return shell(item.title, `<article><a href="/">← Back to proposals</a><p class="eyebrow">Proposal ${item.id}</p>
<h1>${esc(item.title)}</h1><section class="card"><h2>Contract status: ${tansuLabels[item.status]}</h2>
<p>Voting deadline: <time>${new Date(item.deadline * 1000).toISOString()}</time></p>
<p>Ballot mode: ${item.publicVoting ? "Public" : "Anonymous"}</p>
${votingWindowNote(snapshot, item)}
<p>This snapshot does not show vote totals or predict a final result.</p>
<p>Approval is a governance result, not evidence of an award allocation, withdrawal, or payout.</p></section>
<section class="card about"><h2>Ledger provenance</h2>${evidence(snapshot)}</section></article>`, true);
}
