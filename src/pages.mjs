import { proposalContentCid, proposalContentUrl } from "./proposal-content.mjs";
import { memberPath } from "./member-directory.mjs";

const replacements = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = value => String(value).replace(/[&<>"']/g, char => replacements[char]);

export const demoRecords = [
  { id: "archive-index", state: "passed", title: "Index the community archive", recipient: "Example member A", amount: "125",
    asset: "USDC", timing: { label: "Example vote closed", date: "2026-10-02" },
    proposal: ["Recognize the completed work of indexing the community archive. The index brings titles, dates, topics, and source locations into one place so members can find and cite past decisions.",
      "The proposed 125 USDC allocation recognizes the completed index and its maintenance notes. It does not commission future work."],
    attachment: { label: "Sample archive index handover (plain text)", file: "archive-index.txt" }, yes: 8, no: 1, abstain: 1 },
  { id: "member-handbook", state: "voting", title: "Revise the member handbook", recipient: "Example member B", amount: "80",
    asset: "USDC", timing: { label: "Example voting deadline", date: "2026-10-12" },
    proposal: ["Recognize the completed revision of the member handbook. The revision consolidates recurring answers about joining, voting, and finding meeting records.",
      "The proposal requests 80 USDC for the revision already completed. The displayed tally is an example, not a live vote."],
    attachment: { label: "Sample handbook revision notes (plain text)", file: "member-handbook.txt" }, yes: 4, no: 1, abstain: 0 }
];

export function recordPath(record) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.id)) throw new Error("Invalid record ID");
  if (record.state !== "passed" && record.state !== "voting") throw new Error("Invalid vote state");
  return `/${record.state === "passed" ? "awards" : "proposals"}/${record.id}/`;
}

function shell(title, body, onchain = false) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · WhyDRS DUNA</title><script src="/theme.js"></script><link rel="stylesheet" href="/style.css"></head>
<body><a class="skip" href="#content">Skip to content</a><header><a href="/">WhyDRS <small>DUNA</small></a>
<nav aria-label="Portal">${onchain ? '<a href="/">Governance</a>' : '<a href="/#voting">Open votes</a><a href="/#awards">Awards</a><a href="/members/">Members</a>'}</nav>
<label class="theme-control" hidden>Theme <select id="portal-theme"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label></header>
<main id="content">${body}</main><footer>WhyDRS DUNA · ${onchain ? "Tansu ledger read" : "Preview with synthetic records"}</footer></body></html>`;
}

function badge(record) {
  return record.state === "passed" ? '<span class="badge passed">Passed award</span>' : '<span class="badge voting">Vote in progress</span>';
}

export function homePage(records) {
  const groups = [["voting", "Votes in progress"], ["passed", "Completed awards"]];
  const sections = groups.map(([state, label]) => `<section id="${state === "passed" ? "awards" : state}"><h2>${label}</h2>
<ul class="grid">${records.filter(r => r.state === state).map(r => `<li class="card">${badge(r)}
<h3><a href="${recordPath(r)}">${esc(r.recipient)}<span class="sr-only">: ${esc(r.title)}</span></a></h3><p>${esc(r.title)}</p><p class="amount">${esc(r.amount)} ${esc(r.asset)}</p></li>`).join("")}</ul></section>`);
  return shell("Awards and votes", `<section class="hero"><p class="eyebrow">Community record</p>
<h1>Recognize work already done.</h1><p>See what members proposed, how votes are progressing, and which completed contributions earned retroactive awards.</p>
<p class="notice">Preview only: these are sample records, not real votes or allocations.</p></section>
${sections.join("")}<section class="card about" id="claiming"><h2>How claiming will work</h2><p>Recipients will verify a linked public identity, then separately prove control of their receiving wallet. Signup and claiming are not enabled in this preview.</p></section>`);
}

export function detailPage(record, { member = null } = {}) {
  recordPath(record);
  const passed = record.state === "passed";
  const counts = [["yes", "Yes"], ["no", "No"], ["abstain", "Abstain"]].map(([key, label]) => {
    if (!Number.isSafeInteger(record[key]) || record[key] < 0) throw new Error("Invalid vote count");
    return `<dt>${label}</dt><dd>${record[key]}</dd>`;
  });
  const timing = record.timing && /^\d{4}-\d{2}-\d{2}$/.test(record.timing.date)
    ? `<dt>${esc(record.timing.label)}</dt><dd><time datetime="${record.timing.date}">${record.timing.date}</time></dd>` : "";
  const attachment = record.attachment && /^[a-z0-9]+(?:-[a-z0-9]+)*\.txt$/.test(record.attachment.file)
    ? `<li><a href="/evidence/${record.attachment.file}">${esc(record.attachment.label)}</a></li>` : "";
  return shell(`${record.recipient}: ${record.title}`, `<article>
<a href="/#${passed ? "awards" : "voting"}">← Back to ${passed ? "awards" : "open votes"}</a>
<section class="hero record-hero" aria-labelledby="recipient"><p>${badge(record)}</p><p class="eyebrow">${passed ? "Award recipient" : "Proposed recipient"}</p>
<h1 id="recipient">${esc(record.recipient)}</h1>
${member ? `<p><a href="${memberPath(member)}">View sample member profile</a></p>` : ""}<p class="amount">${esc(record.amount)} ${esc(record.asset)}</p>
<p>${passed ? "Example awarded amount" : "Requested amount"}</p>
<p class="notice">Synthetic example. No real vote or award is recorded here.</p></section>
<nav class="record-nav" aria-label="On this page"><a href="#proposal">Proposal</a><a href="#vote">Vote</a><a href="#evidence">Evidence</a><a href="#claim-status">Claim status</a></nav>
<div class="grid"><section class="card" id="vote"><h2>${passed ? "Final vote" : "Current vote"}</h2>
<dl>${counts.join("")}${timing}</dl><p>${passed ? "Example result: passed." : "Example result: pending."}</p></section>
<section class="card" id="claim-status"><h2>Award and claim status</h2>
<p>${passed ? "Claiming is not enabled in this preview." : "No award has been approved."}</p>
${passed ? '<a class="claim-guide" href="/#claiming">How to verify an identity and claim</a>' : ""}</section></div>
<section class="card about" id="proposal"><p class="eyebrow">Proposal text</p><h2>${esc(record.title)}</h2>
${(record.proposal ?? []).map(paragraph => `<p>${esc(paragraph)}</p>`).join("")}</section>
<section class="card about" id="evidence"><h2>Supporting material</h2>
${attachment ? `<ul>${attachment}</ul>` : "<p>No attachments are published for this record.</p>"}
<p>This synthetic record has no linked public identity or Discord discussion.</p></section>
</article>`);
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

function proposalContent(item) {
  const cid = proposalContentCid(item.contentCid);
  const url = proposalContentUrl(cid);
  return `<section class="card about"><h2>Proposal text reference</h2>
${url ? `<p>On-chain IPFS directory: <code>${esc(cid)}</code></p>
<p><a href="${esc(url)}" rel="noreferrer">Open proposal.md at the external IPFS gateway</a></p>
<p>This page has not fetched or independently verified the document. The gateway may not have a copy.</p>` : "<p>No supported proposal content CID was present in this ledger read.</p>"}</section>`;
}

export function governanceDetail(snapshot, item) {
  return shell(item.title, `<article><a href="/">← Back to proposals</a><p class="eyebrow">Proposal ${item.id}</p>
<h1>${esc(item.title)}</h1><section class="card"><h2>Contract status: ${tansuLabels[item.status]}</h2>
<p>Voting deadline: <time>${new Date(item.deadline * 1000).toISOString()}</time></p>
<p>Ballot mode: ${item.publicVoting ? "Public" : "Anonymous"}</p>
${votingWindowNote(snapshot, item)}
<p>This snapshot does not show vote totals or predict a final result.</p>
<p>Approval is a governance result, not evidence of an award allocation, withdrawal, or payout.</p></section>
${proposalContent(item)}
<section class="card about"><h2>Ledger provenance</h2>${evidence(snapshot)}</section></article>`, true);
}

export function memberDirectory(members) {
  return shell("Member directory", `<section class="hero"><h1>Member directory</h1>
<p class="notice">Synthetic preview only. These are not registered members or verified wallets.</p></section>
<section><h2>Sample members</h2><ul class="grid">${members.map(member => `<li class="card">
<h3><a href="${memberPath(member)}">${esc(member.name)}</a></h3><p>${esc(member.bio)}</p></li>`).join("")}</ul></section>`);
}

export function memberDetail(member) {
  memberPath(member);
  return shell(member.name, `<article><a href="/members/">← Back to members</a>
<section class="hero"><p class="eyebrow">Sample member</p><h1>${esc(member.name)}</h1><p>${esc(member.bio)}</p>
<p class="notice">Synthetic preview only. This public key is a fixture, not a verified account or payment destination.</p></section>
<section class="card about"><h2>Public account identifier</h2><p><code>${esc(member.publicKey)}</code></p>
<p>No verified linked identities or profile image are available in this preview.</p></section>
<section class="card about"><h2>Contributions</h2>
${member.contributions.length ? `<ul>${member.contributions.map(record => `<li><a href="${recordPath(record)}">${esc(record.title)}</a> · ${badge(record)}</li>`).join("")}</ul>` : "<p>No sample contributions.</p>"}
<p>Live balance, claim status, and member-funded grant records are unavailable.</p></section>
</article>`);
}
