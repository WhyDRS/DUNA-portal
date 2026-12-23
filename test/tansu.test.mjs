import assert from "node:assert/strict";
import test from "node:test";
import { xdr } from "@stellar/stellar-sdk";
import { configuration, readGovernance } from "../src/tansu.mjs";
import { governanceHome, governanceDetail } from "../src/pages.mjs";

const env = { TANSU_NETWORK: "testnet", TANSU_RPC_URL: "https://rpc.example.org/", TANSU_PROJECT_KEY: "ab".repeat(32), TANSU_PROPOSAL_IDS: "2,7" };
const config = configuration(env);
const sym = xdr.ScVal.scvSymbol;
const map = fields => xdr.ScVal.scvMap(Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)).map(([key,val]) => new xdr.ScMapEntry({key:sym(key),val})));
function fixture({ network = config.passphrase, drop = false, expire = false, status = "Approved", wrongId = false, content } = {}) {
  return {
    async getNetwork() { return { passphrase: network }; },
    async getLedgerEntries(...keys) {
      assert.deepEqual(keys.map(k => String(k.contractData.key.vec[0].sym)), ["Key", "Proposal", "Proposal"]);
      assert.deepEqual(keys.slice(1).map(k => k.contractData.key.vec[2].u32), [2, 7]);
      assert.ok(keys.every(k => k.contractData.key.vec[1].toXdr("base64") === xdr.ScVal.scvBytes(Buffer.from(config.projectKey, "hex")).toXdr("base64")));
      const entries = keys.map((k,i) => ({
        key: xdr.LedgerKey.fromXdr(k.toXdr()),
        liveUntilLedgerSeq: expire && i === 2 ? 120 : 500,
        val: xdr.LedgerEntryData.fromXdr(xdr.LedgerEntryData.contractData(new xdr.ContractDataEntry({
          ext: xdr.ExtensionPoint.v0(), contract: k.contractData.contract, key: k.contractData.key, durability:k.contractData.durability,
          val: i === 0 ? map({}) : map({
            id: xdr.ScVal.scvU32(i===1 ? 2 : wrongId ? 6 : 7), title: xdr.ScVal.scvString(i === 1 ? "Discuss archive" : "<img>"),
            status: xdr.ScVal.scvVec([sym(i === 1 ? "Active" : status)]),
            ...(content === undefined ? {} : { ipfs: content }),
            vote_data: map({ public_voting: xdr.ScVal.scvBool(i === 1), voting_ends_at: xdr.ScVal.scvU64(1760000000n) })
          })
        })).toXdr())
      })).reverse();
      return { entries: drop ? entries.slice(1) : entries, latestLedger: 123 };
    }
  };
}

test("configured RPC reads scoped project and proposal keys, retaining on-chain status and provenance", async () => {
  const s = { ...await readGovernance(config, fixture()), observedAt: 1760000000000 };
  assert.deepEqual(s.proposals.map(p => [p.id,p.status,p.publicVoting]), [[2,"Active",true],[7,"Approved",false]]);
  assert.equal(s.latestLedger,123);
  assert.match(governanceHome(s), /\/governance\/7\//);
  assert.doesNotMatch(governanceHome(s), /sample records|<img>/);
  assert.match(governanceDetail(s,s.proposals[1]), /Approval is a governance result, not evidence of an award allocation/);
  assert.match(governanceDetail(s,s.proposals[1]), /Ballot mode: Anonymous/);
});

test("partial configuration, unsupported networks and duplicate IDs are rejected", () => {
  assert.equal(configuration({}),null);
  for (const tweaks of [{TANSU_PROJECT_KEY:"bad"},{TANSU_RPC_URL:"http://x"},{TANSU_NETWORK:"prototype"},{TANSU_PROPOSAL_IDS:"2,2"},{TANSU_PROPOSAL_IDS:"4294967296"}]) {
    assert.throws(() => configuration({...env,...tweaks}));
  }
});

test("wrong network or incomplete/incompatible ledger response fails closed", async () => {
  for (const [failure, pattern] of [[{network:"wrong"},/network mismatch/],[{drop:true},/Missing/],[{expire:true},/expired/],[{status:"NewStatus"},/Unsupported/],[{wrongId:true},/ID mismatch/]]) {
    await assert.rejects(readGovernance(config, fixture(failure)),pattern);
  }
});

test("rendered vote windows do not turn a deadline into a contract outcome", async () => {
  const snapshot = await readGovernance(config, fixture());
  const [active, approved] = snapshot.proposals;
  const justBefore = { ...snapshot, observedAt: active.deadline * 1000 - 1 };
  const atDeadline = { ...snapshot, observedAt: active.deadline * 1000 };

  assert.match(governanceHome(justBefore), /deadline had not passed/);
  assert.match(governanceHome(atDeadline), /deadline passed.*still reports Active/);
  const detail = governanceDetail(atDeadline, active);
  assert.match(detail, /Contract status: Active/);
  assert.match(detail, /does not show vote totals or predict a final result/);
  assert.doesNotMatch(detail, /Contract status: Approved/);
  const approvedDetail = governanceDetail(justBefore, approved);
  assert.match(approvedDetail, /Contract status: Approved/);
  assert.doesNotMatch(approvedDetail, /deadline had not passed|deadline passed when/);
});

test("proposal content reference uses only a supported on-chain CID", async () => {
  const cid = "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
  const snapshot = { ...await readGovernance(config, fixture({ content: xdr.ScVal.scvString(cid) })), observedAt: 1760000000000 };
  assert.equal(snapshot.proposals[1].contentCid, cid);
  const html = governanceDetail(snapshot, snapshot.proposals[1]);
  assert.match(html, new RegExp(`href="https://ipfs.filebase.io/ipfs/${cid}/proposal.md"`));
  assert.match(html, /has not fetched or independently verified the document/);
  assert.doesNotMatch(html, /<iframe|<object|<embed|src="https:\/\/ipfs/);
  for (const content of [undefined, xdr.ScVal.scvU32(5), xdr.ScVal.scvString("https://evil.example/file"), xdr.ScVal.scvString(cid + "\n"), xdr.ScVal.scvString(cid + "/../other"), xdr.ScVal.scvString(cid + '" onclick="alert(1)')]) {
    const s = { ...await readGovernance(config, fixture({ content })), observedAt: 1760000000000 };
    assert.equal(s.proposals[1].contentCid, null);
    assert.match(governanceDetail(s, s.proposals[1]), /No supported proposal content CID/);
    assert.doesNotMatch(governanceDetail(s, s.proposals[1]), /href="https:\/\/ipfs.filebase.io|evil.example|onclick=/);
  }
  assert.doesNotMatch(governanceDetail(snapshot, { ...snapshot.proposals[1], contentCid: "https://evil.example/" }), /evil.example/);
});
