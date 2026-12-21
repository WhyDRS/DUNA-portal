# WhyDRS mailbox eligibility

Mailbox eligibility is a member benefit, not a prerequisite for membership, voting, or receiving an award. The initial policy evaluator is server-only. It does not create an address, provision a mailbox, issue credentials, or grant access.

Use the same verified wallet session as the rest of the authenticated portal. The server must load the member by the registered Stellar public key and obtain voting power from an approved authority. Configure the authority identifier, minimum voting power in exact integer units, and maximum snapshot age together. Never accept session verification flags, voting power, the threshold, or the evaluation clock from the browser.

The evaluator distinguishes missing configuration, missing wallet sign-in, unavailable member voting power, and a valid balance below the threshold. A snapshot must match the signed-in key and configured authority and be recent. Crossing the threshold does not authorize mailbox login.

Before enabling real provisioning, choose the WhyDRS voting-power authority and units, the approved threshold and eligibility rules, the mail provider, and how entitlement changes affect already-provisioned mailboxes. An eventual IMAP or SMTP gateway would need an explicit authentication integration; ordinary IMAP and SMTP do not accept a raw Stellar-wallet signature. Any future protocol bridge should use scoped mail credentials issued by a trusted service after wallet authentication, not receive or store wallet secrets.
