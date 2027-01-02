# Owner steps for the Almash businesses

The one list of what only the owner can do (REQ-022). Written Dec 24 2026; the `server-job` workflow with the job `app-stats` shows which keys a site already has. Everything before each click is done by Claude: ask for a step by its number and the page is opened at the right place. Paste secrets only on the page named, never in a chat.

## Opens the most

| # | Where | What to press | What it opens |
|---|---|---|---|
| 1 | The registrar of tokenrocket.ca (Netfirms) | Domain, Nameservers, paste the two names Cloudflare shows for that domain, Save | TokenRocket goes live |
| 2 | Any registrar | Buy buybackprogram.ca (nobody holds it: accounts-check, Jan 2 2027) and set the two Cloudflare names. Pick and buy AdRunners' domain (adrunners.ca belongs to a stranger) | BuyBack and AdRunners go live |
| 3 | Quo, the Almash workspace, Billing | Top up, switch on auto-recharge | Texts sent by the Almash sites |
| 4 | Quo, the Almash workspace, Settings, API; then hub.almash.ca, Phone | Make a key and copy it. On Phone press Add the Quo key, paste it, Save. The hub says at once if it is the right account | Calls and texts in the hub's inbox, and texts from the sites |
| 5 | Airwallex, the Almash account | Finish the business check | Card payments on Zillions, CleanGuys, Boook, Ajar, AdRunners and BuyBack, and the paid plans |
| 6 | Cloudflare Turnstile | Add widget for the four live sites, paste the two keys in `APP_SECRETS` of each repository | The bot check on public forms |
| 7 | Cloudflare, Workers AI | Make a token; paste `AI_API_KEY` and `CLOUDFLARE_ACCOUNT_ID` in the almash repository secrets, run the `ai-env` workflow | The parts of the sites that need a model |

## App stores

| # | Where | What to press | What it opens |
|---|---|---|---|
| 8 | ServiceOntario | Finish the company name change that the store accounts wait for | Steps 9 and 10 |
| 9 | Apple Developer | Enrol the company, pay the yearly fee | iPhone apps of every brand |
| 10 | Google Play Console | Confirm the company, pay the one-time fee | Android apps of every brand |

## When you have a minute

| # | Where | What to press | What it opens |
|---|---|---|---|
| 11 | Cloudflare, Email Routing, for the domains of AdRunners, TokenRocket and BuyBack (after 1 and 2) | Enable, then the link in the confirmation email | Mail to those addresses |
| 12 | CarmaCars Admin, then hub.almash.ca, Cards | Make a read-only key, paste it on the CarmaCars card | The CarmaCars card in the hub (REQ-005) |
| 13 | Google Search Console | Sign in when Claude asks, press Connect for each site | Keyword reports (REQ-012) and index checks |
| 14 | ChatGPT, business profiles | Claim each business, finish the check | REQ-025 |
| 15 | Twilio | Make the Almash account, pay the first top-up | Staff extensions on the shared line (REQ-065) |
| 16 | The old Vercel and Supabase accounts | Say yes to deleting the projects: Claude lists them first, you press Delete | No more emails and bills from them (REQ-019) |
| 17 | Shopify admin | Revoke the old access token of the first Zillions shop | Closes the last open point of REQ-010 |
| 18 | The workflow `backup-drive`, connect, then google.com/device | Type the code it shows, choose the company's Google account, Allow. Before it, once: the Google Cloud client and three secrets, steps 1 to 5 of `docs/runbooks/second-backup-copy.md` | The second copy of every backup (REQ-139) |
| 19 | Your laptop, Terminal, then each repository on GitHub: Settings, Secrets and variables, Actions, New repository secret | Run `claude setup-token` and approve it in the browser. Add the token it shows as `CLAUDE_CODE_OAUTH_TOKEN` in all nine: almash, ajar, boook.ca, zillions, cleanguys, adrunners, tokenrocket.ca, buybackprogram.ca, piggybank. The reviews then use your Claude plan | The AI review of every pull request (REQ-079). Until then its check is green but it reads nothing: checked Dec 26, no repository has the token |
| 20 | hub.almash.ca | Tell Claude "send the hub link", open the link within 24 hours, choose a password, scan the code with an authenticator app | Your sign-in to the hub, with everyone who waits in one list (REQ-141) |

## Decisions, with what is used until you answer

1. PiggyBank's server and card partner (REQ-007): nothing is bought; the site stays off.
2. The company named in the terms: Almash Corp today. After step 8 one constant per brand changes.
3. Plan prices: Free, and Pro at CA$15 a month. An Admin can change both.
