# WhyDRS DUNA portal

A public record of proposals and retroactive awards for completed contributions, not a job or bounty board.

```sh
npm test
npm run build
python3 -m http.server --directory dist 8080
```

Open http://localhost:8080. The static preview uses labeled synthetic data. It does not expose real votes, claim eligibility, or funds.

The [portal brief](https://github.com/blocktransfer/SEC-publications/blob/5be1503e50cf92e4dd7f6f371bc65b2f8169995c/comments/transfer-agent-rules/~nil/.no-time/duna-portal.md) is the product scope. Subsequent slices cover authoritative governance records; the registrar, verified identities, and wallet control; proposal creation and attachments; contract-backed awards, claims, balances, and asset choice; member-funded grants; tax/accounting exports; account controls and theme; and configurable email eligibility. The separate custody contract is not implemented here.
