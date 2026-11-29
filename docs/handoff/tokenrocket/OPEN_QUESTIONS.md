# TokenRocket open questions

Only decisions that block building. Each has a default; work proceeds on the default until the owner answers. Answers go into settings or `docs/KNOWLEDGE_BASE.md`, never into code constants.

| # | Question | Blocks | Default if no answer |
|---|---|---|---|
| 1 | Which domain is live, and is a Google Business Profile wanted? | R1 deploy | `tokenrocket.ca` (the existing code's `metadataBase`, canonical and sender domain); no Business Profile (online service, no storefront). |
| 2 | How are crypto payments taken? | R4 | Direct to company-owned wallets shown on the invoice (USDC and USDT on the chains the owner lists in settings), Finance confirms the transaction id, the ledger records the CAD value at receipt. No custodial processor. Off until the owner types the addresses. |
| 3 | Which regions are refused, and which services need KYC? | R1 form, R4 KYC | Refuse enquiries from the countries on the Canadian and US sanctions lists (a settings list); KYC off for every service until the owner names one. |
| 4 | Billing currency? | R2 | USD for international clients, CAD for Canadian clients (HST applies only to them); price list holds both. |
| 5 | Does Stripe accept the account for web3 marketing services? | R2 | Apply under the brand's legal entity with an honest description (marketing and community services, no token sales). If refused: invoices payable by wire or e-Transfer recorded as manual payments, crypto from R4. |
| 6 | Which developer account publishes the iOS and Android apps? | R2a | Almash Corp's Apple Developer Program and Google Play Console organisation accounts. Apple shows the legal entity as seller; Google Play shows "TokenRocket". No crypto features inside the app. |
| 7 | Are the results stats (community members, users acquired, launches, team size) provable? | R1 | Shown only where a source note is on file in settings; otherwise hidden (EXISTING.md quality note 4). |
