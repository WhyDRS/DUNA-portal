import { StrKey } from "@stellar/stellar-sdk";

export const MAX_ATTACHMENT_BYTES = 50_000_000;

function required(value, limit, name) {
  if (typeof value !== "string" || !value.trim() || value.length > limit) {
    throw new TypeError(`Invalid ${name}`);
  }
  return value.trim();
}

function https(value) {
  const raw = required(value, 2048, "URL");
  if (!/^https:\/\//i.test(raw) || /[\\\u0000-\u0020\u007f]/u.test(raw)) throw new TypeError("Expected HTTPS URL");
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password) throw new TypeError("Expected HTTPS URL without credentials");
  return url;
}

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (s) => s.replace(/[&<>"']/g, (c) => entities[c]);

// Intentionally a restricted Markdown subset, not a CommonMark implementation.
// Only renderer-owned elements and HTTPS hrefs can enter its HTML output.
function inline(text) {
  let output = "";
  let offset = 0;
  for (const match of text.matchAll(/(!?)\[([^\]\n]+)\]\(([^)\s]+)\)/g)) {
    output += escape(text.slice(offset, match.index));
    let url;
    if (!match[1]) {
      try { url = https(match[3]); } catch { /* Keep unsupported links literal. */ }
    }
    output += url ? `<a href="${escape(url.href)}">${escape(match[2])}</a>` : escape(match[0]);
    offset = match.index + match[0].length;
  }
  return output + escape(text.slice(offset));
}

export function renderProposalText(body, format) {
  const input = required(body, 20_000, "proposal text");
  if (format === "plain") return `<p>${escape(input).replace(/\r\n?|\n/g, "<br>")}</p>`;
  if (format !== "markdown") throw new TypeError("Invalid proposal format");

  const html = [];
  let list = [];
  const flush = () => {
    if (list.length) html.push(`<ul>${list.join("")}</ul>`);
    list = [];
  };
  for (const line of input.split(/\r\n?|\n/)) {
    const item = /^[-*] +(.+)$/u.exec(line);
    if (item) {
      list.push(`<li>${inline(item[1])}</li>`);
      continue;
    }
    flush();
    const heading = /^(#{1,6}) +(.+)$/u.exec(line);
    if (heading) html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
    else if (line.trim()) html.push(`<p>${inline(line)}</p>`);
  }
  flush();
  return html.join("\n");
}

function discord(value) {
  const url = https(value);
  if (url.host !== "discord.com" || url.search || url.hash
      || !/^\/channels\/\d{17,20}\/\d{17,20}(?:\/\d{17,20})?$/u.test(url.pathname)) {
    throw new TypeError("Invalid Discord discussion link");
  }
  return url.href;
}

function externalIdentities(entries) {
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 10) {
    throw new TypeError("Expected external recipient profiles");
  }
  const seen = new Set();
  return entries.map(({ provider, url: input }) => {
    const url = https(input);
    const escaped = url.pathname.replace(/\/$/u, "");
    const valid = provider === "github"
      ? url.host === "github.com" && /^\/[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/iu.test(escaped)
      : provider === "x"
        ? ["x.com", "twitter.com"].includes(url.host) && /^\/[a-z0-9_]{1,15}$/iu.test(escaped)
        : provider === "discord" && url.host === "discord.com" && /^\/users\/\d{17,20}$/u.test(escaped);
    if (!valid || url.search || url.hash) throw new TypeError("Invalid external profile link");
    const host = provider === "x" ? "x.com" : url.host;
    const canonical = `https://${host}${escaped.toLowerCase()}`;
    if (seen.has(canonical)) throw new TypeError("Duplicate external profile");
    seen.add(canonical);
    return { provider, url: canonical };
  });
}

/**
 * Bind these adapters on the server. authenticatedMember must resolve an opaque
 * server request context to an authenticated public key, never trust a browser
 * claim about the actor. Registrar and attachment adapters must enforce access,
 * resolve stable identifiers, and derive metadata from server-owned records.
 * Output is an unsubmitted draft; no persistence or ownership proofs are made.
 */
export async function validateProposalDraft(input, context, services) {
  const proposer = await services.authenticatedMember(context);
  if (typeof proposer !== "string" || !StrKey.isValidEd25519PublicKey(proposer)
      || !await services.isRegisteredMember(proposer)) throw new Error("Authenticated member required");

  const title = required(input.title, 160, "title");
  const body = required(input.body, 20_000, "proposal text");
  const completedWork = required(input.completedWork, 8_000, "completed work");
  const bodyHtml = renderProposalText(body, input.format);
  const discussion = discord(input.discussion);
  const asset = required(input.asset, 120, "asset identifier");
  const decimals = await services.approvedAssetDecimals(asset);
  const amount = input.amount;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18 || typeof amount !== "string" || amount !== amount.trim()
      || !/^(?:0|[1-9]\d{0,18})(?:\.\d{1,18})?$/u.test(amount)
      || (amount.split(".")[1]?.length ?? 0) > decimals || !/[1-9]/u.test(amount)) {
    throw new TypeError("Invalid award amount or unsupported asset");
  }

  let recipient;
  if (input.recipient?.kind === "member") {
    const { account } = input.recipient;
    if (typeof account !== "string" || !StrKey.isValidEd25519PublicKey(account)
        || !await services.isRegisteredMember(account)) throw new TypeError("Recipient is not a registered member");
    recipient = { kind: "member", account };
  } else if (input.recipient?.kind === "external") {
    recipient = { kind: "external", profiles: externalIdentities(input.recipient.profiles) };
  } else throw new TypeError("Expected a member or external recipient");

  const ids = input.attachmentIds === undefined ? [] : input.attachmentIds;
  if (!Array.isArray(ids) || ids.length > 20 || new Set(ids).size !== ids.length) {
    throw new TypeError("Invalid attachment list");
  }
  const attachments = [];
  for (const id of ids) {
    if (typeof id !== "string" || id !== id.trim() || !/^[a-zA-Z0-9_-]{1,128}$/u.test(id)) throw new TypeError("Invalid attachment ID");
    const record = await services.resolveAttachment(id, proposer);
    if (!record || !Number.isSafeInteger(record.bytes) || record.bytes < 1 || record.bytes > MAX_ATTACHMENT_BYTES) {
      throw new TypeError("Attachment exceeds bounds or is unavailable");
    }
    attachments.push({ id, bytes: record.bytes, url: https(record.url).href });
  }
  return { proposer, title, body, format: input.format, bodyHtml, completedWork, discussion, asset, amount, recipient, attachments };
}
