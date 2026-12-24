# WhyDRS DUNA portal

A public record of proposals and retroactive awards for completed contributions, not a job or bounty board.

```sh
npm test
npm run build
python3 -m http.server --directory dist 8080
```

Open http://localhost:8080. The static preview uses labeled synthetic data. It does not expose real votes, claim eligibility, or funds. The sample member directory links contributions to public-key-shaped fixtures that are not verified accounts or payment destinations. It is unavailable in Tansu ledger mode until a real registrar is integrated.

The [portal brief](https://github.com/blocktransfer/SEC-publications/blob/5be1503e50cf92e4dd7f6f371bc65b2f8169995c/comments/transfer-agent-rules/~nil/.no-time/duna-portal.md) is the product scope. Subsequent slices cover authoritative governance records; the registrar, verified identities, and wallet control; proposal creation and attachments; contract-backed awards, claims, balances, and asset choice; member-funded grants; tax/accounting exports; account controls and theme; and configurable email eligibility. The separate custody contract is not implemented here.

## Tansu ledger mode

Set `TANSU_NETWORK` (`testnet` or `mainnet`), `TANSU_RPC_URL` (HTTPS), `TANSU_PROJECT_KEY` (the verified 32-byte project key as hex), and `TANSU_PROPOSAL_IDS` (comma-separated u32 IDs). Then run `npm ci` and `npm run build`. If any setting is present, incomplete configuration or a failed ledger read fails the build; demo records are not used in its place. A successful build renders only the selected on-chain proposals and cites the network, contract, project key, and ledger read. Each page reports the contract status at the ledger read and compares Active proposals’ deadlines against the displayed UTC build time. A passed deadline does not establish a final result. When the proposal’s on-chain IPFS field contains a supported CID, the detail page links to the directory’s `proposal.md` through Tansu’s documented gateway. It does not fetch, render, or verify the document automatically; the external gateway may not have a copy. A missing or unsupported CID does not invalidate the contract status. The view does not show vote totals, submit transactions, or infer custody outcomes.

Storage keys and deployment IDs follow [Tansu at 3322939](https://github.com/Consulting-Manao/tansu/tree/3322939ba594da03a08d78ee364c15ebd3fa5702). Recheck the storage layout for upgrades. No WhyDRS project or proposal IDs are shipped as defaults.
