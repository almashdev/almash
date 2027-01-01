# The pages where customers pay (hub 0045)

The card number is typed into the payment provider's own frame, never into our page. Our page around that frame can still be attacked: a changed script could show a false form, or another wallet address. So every page where a customer pays, on every open business, is read once a day from outside and compared (PCI DSS 6.4.3 and 11.6.1). Ported from the reference platform's REQ-1408.

## The pages

| Business | Page read | What the customer does there |
| --- | --- | --- |
| Ajar | `/pay/<made-up link>` | Card for a rental, a cart or a plan |
| Boook | `/pay/card/<made-up id>` | Card for a stay or a tip |
| Zillions | `/checkout`, `/order/<made-up link>`, `/pay/<made-up link>` | Order form, card for an order, card for a store plan |
| CleanGuys | `/pay/<made-up link>` | Card for a deposit, an invoice or a tip |
| AdRunners | `/pay/<made-up link>` | Card for a slot |
| TokenRocket | `/pay/<made-up link>` | Crypto to a wallet address |

BuyBack pays its customers and Almash takes enquiries only, so neither has a page. PiggyBank checks its own on its own server.

A pay page opens only with a customer's private link, and the hub never holds one. It uses a made-up link of the right shape. The site answers "not found" (404), with the same security headers as the real page, and it names the same script files: on Dec 26 the file that opens the card form was in the list on Ajar, Boook, Zillions (both) and CleanGuys. AdRunners and TokenRocket work the same way in their code; their first read shows it live. `/checkout` is the only page that opens as customers see it.

## What is compared

1. **Headers**: content security policy (without its key, which is new on every request), HSTS, content type, frame, referrer, permissions and opener policy. A changed or missing one is named, also when it came with a release.
2. **Where scripts come from**: the policy, the script tags and the page's own data. Each place must be in the page's list (`script_hosts`), also after a release.
3. **Scripts inside the page**: by SHA-256. Page data must be plain JSON, so it holds no code. React's and Cloudflare's fixed scripts are known by fingerprint. A new one needs a release and the page's own key.
4. **Script files of the site**: by SHA-256. Another content under the same name needs a release. A file that is new on the page must be older than the version, because a switch in Settings (cookie notice, game) can show another part of the same release.

"A release" means that the version in the site's `/api/health` changed. The files and inside scripts of the new version then become what is expected.

| Allowed place | Why |
| --- | --- |
| `challenges.cloudflare.com` | The bot check on forms |
| `static`, `checkout` (and `-demo`) under `airwallex.com` | The card form |
| `applepay.cdn-apple.com`, `pay.google.com` | Apple Pay and Google Pay buttons |

A new pay page or a new place is a line in a migration, with its reason here.

## When it runs and when it alerts

- From 6:00 Toronto, once a day for each page. The result is on the Businesses page, and each completed read is a line in `hub.job_runs` (job `payment-page`): that is the evidence.
- A difference is read again a minute later. Only when it is still there does the business get one urgent alert, `hub:payment-page`, with the page and the cause. The page is then read every hour, and a clean read closes the alert.
- A page that cannot be read is tried every hour. After two days it is a softer alert (level warn). A site that is down has its own alert already.

## After an alert

If a release or a setting explains it, the owner presses **Accept the change** on the Businesses page: what was found becomes what is expected, and the audit log keeps who accepted what. If nothing explains it, treat it as an attack: switch card payments off on that site, keep the evidence, compare the server's files with the release, and tell the payment provider.

## What this check cannot see

- The open card form of a real payment, and anything only a real link shows. The provider's own script is loaded later by the browser: its address is checked, its content is not, because the provider changes it without notice.
- Code shown only to some visitors. What a browser extension or a virus on the customer's device adds.
- A change that arrives inside a release: the new files become what is expected. The checks before a release and the locks on GitHub and the server cover that.
- Someone with full control of a server.
- What was wrong before the first read: the first read is the starting point, except for the list of places and the three headers every page needs.

When Next is upgraded on the sites, upgrade the hub too: `src/lib/payment-page.test.ts` then shows whether React's fixed scripts changed.
