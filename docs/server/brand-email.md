# Brand email without more Workspace seats (REQ-089)

Owner, Dec 7: info@almash.ca is already a Google Workspace account; map every brand's email without another Workspace account or user.

## Decision

| Job | How | Cost |
| --- | --- | --- |
| Receive (hello@, billing@, privacy@ and the brand desk, on every brand domain) | Cloudflare Email Routing: one rule per address, all forwarding to the single verified destination info@almash.ca | free |
| Send from the apps (booking, payment, staff, owner mail) | Amazon SES on the Almash AWS account, one verified domain identity per brand, Reply-To set to that brand's desk | per use |
| Staff reply by hand to a brand desk | Reply inside the brand's Staff portal (it sends through SES from the desk address). Optional: Gmail "Send mail as" through SES SMTP for one or two desks | free |

## Why not the other options

- Workspace domain aliases or secondary domains: free, but every brand domain mirrors the same local parts onto almash.ca, so hello@cleanguys.ca and hello@boook.ca both land in hello@almash.ca. That mixes brands and breaks the discreet supply-side rule. Aliases per user are also capped (30), and 9 brands times 4 desks is 36.
- A Workspace user per brand: costs a seat each. Refused by the owner.
- Cloudflare Email Sending: not used (see CLAUDE.md, SES for sending). Only Email Routing, inbound, is used.

## Per brand domain (almash.ca, zillions.ink, cleanguys.ca, adrunners.ca, tokenrocket.ca, ajar.rent, boook.ca, buybackprogram.ca, and PiggyBank's own domain)

1. Cloudflare Email Routing on: it adds its MX and SPF records. almash.ca keeps Google MX (it is the Workspace domain), so its desks are Workspace aliases of info@ instead.
2. Add the address rules, each forwarding to info@almash.ca. Verify the destination once (a mail arrives in info@).
3. SES (Almash AWS account, a region of the owner's choice, ca-central-1 like CarmaCars): create the domain identity, Easy DKIM, custom MAIL FROM `mail.<domain>`. Publish the 3 DKIM CNAMEs plus the MAIL FROM MX and TXT in the brand's Cloudflare zone. Add `include:amazonses.com` to SPF only if no custom MAIL FROM is used.
4. DMARC `v=DMARC1; p=none; rua=mailto:info@almash.ca` first; tighten after two clean weeks of reports.
5. One configuration set, an SNS topic and an HTTPS subscription to the brand's `/api/webhooks/ses` route (bounces and complaints); `AWS_SES_CONFIGURATION_SET` and `SES_SNS_TOPIC_ARN` in the brand's env.
6. IAM user with only ses:SendEmail and ses:SendRawEmail; the owner pastes its keys as `AWS_SES_ACCESS_KEY_ID` and `AWS_SES_SECRET_ACCESS_KEY` (never typed by an assistant, never committed).
7. Request production access once for the account (one form lists all brands; AWS asks for use case, bounce and complaint handling, and that marketing goes elsewhere).
8. Test: a mail to hello@ reaches info@almash.ca; an app mail shows `dkim=pass` for the brand domain.

## Rules

- Keep the CarmaCars AWS account and CarmaCars domains out of this; they are separate.
- A brand's desk addresses never mention another brand.
