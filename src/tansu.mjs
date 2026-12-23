import { Address, Networks, rpc, xdr } from "@stellar/stellar-sdk";
import { proposalContentCid } from "./proposal-content.mjs";

// Published deployments, pinned to upstream 3322939ba594da03a08d78ee364c15ebd3fa5702.
export const deployments = Object.freeze({
  testnet: { passphrase: Networks.TESTNET, contract: "CBXKUSLQPVF35FYURR5C42BPYA5UOVDXX2ELKIM2CAJMCI6HXG2BHGZA" },
  mainnet: { passphrase: Networks.PUBLIC, contract: "CDXINK2T3P46M4LWK35FVIXXHJ2XHAS4FOVCGVPJ63YV5OVTM24IY5BI" }
});
const statuses = new Set(["Active", "Approved", "Rejected", "Cancelled", "Malicious", "Vetoed"]);
const validId = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;

export function configuration(env) {
  const { TANSU_NETWORK: network, TANSU_RPC_URL: endpoint, TANSU_PROJECT_KEY: key, TANSU_PROPOSAL_IDS: ids } = env;
  if ([network, endpoint, key, ids].every(value => value === undefined)) return null;
  if (!Object.hasOwn(deployments, network) || !/^[a-fA-F0-9]{64}$/.test(key ?? "")) throw new Error("Invalid Tansu network or project key");
  const url = new URL(endpoint ?? "");
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("Use an HTTPS Tansu RPC URL without embedded credentials");
  const raw = (ids ?? "").split(",");
  const proposalIds = raw.map(Number);
  if (raw.length > 100 || !raw.every(s => /^(0|[1-9][0-9]*)$/.test(s)) || !proposalIds.every(validId) ||
      new Set(proposalIds).size !== proposalIds.length) throw new Error("Set 1–100 distinct comma-separated Tansu proposal IDs");
  return { network, endpoint: url.toString(), projectKey: key.toLowerCase(), proposalIds, ...deployments[network] };
}

function ledgerKey(config, variant, ...fields) {
  return xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(config.contract).toScAddress(),
    durability: xdr.ContractDataDurability.persistent,
    key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(variant), xdr.ScVal.scvBytes(Buffer.from(config.projectKey, "hex")), ...fields])
  }));
}

function field(map, name) {
  return map?.type === "scvMap" ? map.map?.find(entry => entry.key.type === "scvSymbol" && String(entry.key.sym) === name)?.val : undefined;
}

function proposal(value, id) {
  if (value.type !== "scvMap" || field(value, "id")?.u32 !== id) throw new Error("Tansu proposal ID mismatch");
  const title = field(value, "title")?.str?.toString();
  const union = field(value, "status")?.vec;
  const status = union?.length === 1 ? union[0].sym?.toString() : "";
  const voting = field(value, "vote_data");
  const rawDeadline = field(voting, "voting_ends_at")?.u64;
  const deadline = rawDeadline === undefined ? NaN : Number(rawDeadline.toString());
  const publicVoting = field(voting, "public_voting")?.b;
  if (!title || !statuses.has(status) || !Number.isSafeInteger(deadline) || deadline < 0 ||
      deadline > 8_640_000_000_000 || typeof publicVoting !== "boolean") throw new Error("Unsupported Tansu proposal fields");
  const ipfs = field(value, "ipfs");
  const contentCid = ipfs?.type === "scvString" ? proposalContentCid(ipfs.str.toString()) : null;
  return { id, title, status, deadline, publicVoting, contentCid };
}

export async function readGovernance(config, server = new rpc.Server(config.endpoint, { timeout: 12000 })) {
  if ((await server.getNetwork()).passphrase !== config.passphrase) throw new Error("Tansu RPC network mismatch");
  const keys = [ledgerKey(config, "Key"), ...config.proposalIds.map(id => ledgerKey(config, "Proposal", xdr.ScVal.scvU32(id)))];
  const { entries, latestLedger } = await server.getLedgerEntries(...keys);
  if (!Number.isSafeInteger(latestLedger) || latestLedger < 1) throw new Error("Invalid Tansu ledger sequence");
  const entriesByKey = new Map(entries.map(entry => [entry.key.toXdr("base64"), entry]));
  const read = key => {
    const entry = entriesByKey.get(key.toXdr("base64"));
    const data = entry?.val?.type === "contractData" && entry.val.contractData;
    if (!data || (entry.liveUntilLedgerSeq !== undefined && entry.liveUntilLedgerSeq < latestLedger) ||
        data.contract.toXdr("base64") !== key.contractData.contract.toXdr("base64") ||
        data.key.toXdr("base64") !== key.contractData.key.toXdr("base64") ||
        data.durability.name !== "persistent") throw new Error("Missing, expired, or mismatched Tansu ledger entry");
    return data.val;
  };
  if (read(keys[0]).type !== "scvMap") throw new Error("Unsupported Tansu project entry");
  return {
    network: config.network, contract: config.contract, projectKey: config.projectKey, latestLedger,
    proposals: config.proposalIds.map((id, i) => proposal(read(keys[i + 1]), id))
  };
}
