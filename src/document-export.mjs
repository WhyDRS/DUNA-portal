// Server-side projection for trusted, already-authenticated callers only.
// Never construct auth from a client request body. No filing or tax advice.
const fields = ["id", "kind", "date", "assetCode", "assetIssuer", "amount",
  "valuationCurrency", "valuationAmount"];

function text(value, label, max = 128) {
  if (typeof value !== "string" || !value || value.length > max ||
      value.trim() !== value || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}

function decimal(value, label) {
  if (!/^(0|[1-9][0-9]{0,29})(\.[0-9]{1,14})?$/.test(text(value, label, 45))) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}

function civilDate(value) {
  const date = text(value, "record date", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid record date");
  const instant = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(instant.valueOf()) || instant.toISOString().slice(0, 10) !== date) {
    throw new Error("Invalid record date");
  }
  return date;
}

function currency(value) {
  if (!/^[A-Z]{3}$/.test(text(value, "valuation currency", 3))) {
    throw new Error("Invalid valuation currency");
  }
  return value;
}

function project(record) {
  if (!["award", "claim"].includes(record.kind)) throw new Error("Invalid history kind");
  if (record.valuation?.verified !== true) throw new Error("Unknown or unverified valuation");
  return {
    id: text(record.id, "record ID"),
    kind: record.kind,
    date: civilDate(record.date),
    assetCode: text(record.asset?.code, "asset code", 12),
    assetIssuer: record.asset?.issuer == null ? null : text(record.asset.issuer, "asset issuer", 56),
    amount: decimal(record.amount, "asset amount"),
    valuationCurrency: currency(record.valuation.currency),
    valuationAmount: decimal(record.valuation.amount, "valuation amount"),
  };
}

// Operator-configured labels and reference amounts only; this function neither
// recommends a form nor makes a determination about filing or eligibility.
function metadata(config) {
  if (config === undefined) return undefined;
  if (!config || !Array.isArray(config.referenceEntries)) throw new Error("Invalid document metadata");
  return {
    referenceEntries: config.referenceEntries.map(entry => ({
      label: text(entry?.label, "reference label"),
      ...(entry.threshold === undefined ? {} : {
        threshold: {currency: currency(entry.threshold?.currency),
          amount: decimal(entry.threshold?.amount, "reference threshold")},
      }),
    })),
  };
}

function csvCell(value) {
  const valueText = String(value ?? "");
  // Quoting alone doesn't stop Excel from evaluating formula-leading cells.
  const safe = /^[=+@-]/u.test(valueText.normalize("NFKC").trimStart()) ? "'" + valueText : valueText;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function exportMemberDocuments({auth, memberId, records, format, configuration} = {}) {
  if (auth?.authenticated !== true || text(auth.memberId, "authenticated member ID") !== memberId) {
    throw new Error("Member authorization required");
  }
  if (!["csv", "json"].includes(format)) throw new Error("Unsupported export format");
  if (!Array.isArray(records)) throw new Error("Invalid history records");

  // Scope before touching private payload or valuations for another member.
  const owned = records.filter(record => record?.memberId === memberId).map(project);
  if (format === "json") {
    return {
      contentType: "application/json; charset=utf-8",
      filename: "duna-award-and-claim-history.json",
      body: JSON.stringify({schemaVersion: 1, entries: owned, referenceMetadata: metadata(configuration)}, null, 2) + "\n",
    };
  }

  return {
    contentType: "text/csv; charset=utf-8",
    filename: "duna-award-and-claim-history.csv",
    body: [fields.join(","), ...owned.map(row => fields.map(key => csvCell(row[key])).join(","))].join("\r\n") + "\r\n",
  };
}
