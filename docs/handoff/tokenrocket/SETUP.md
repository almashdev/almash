# TokenRocket setup

Everything outside the code. "Owner must click" lists only what needs the owner's own account, signature, payment, identity or password; everything else Claude does through APIs or, when no API exists, in the owner's browser (Claude says at once when the laptop or browser must be on). Each open step also shows in Admin > Today as an owner step (inventory row Owner-steps annotation) until done. Never paste a secret into chat, a commit or a doc: secrets go into the server env file (`almash secret set tokenrocket NAME`) and the GitHub environment `production`.

Domain in this file: `<tokenrocket domain>` (see OPEN_QUESTIONS if not settled).

## Already done once for all Almash businesses (check, do not redo)

These belong to the hub phases (spec section 13). Claude checks each and only asks if one is missing.

- GitHub organisation `almashdev` with the Claude GitHub app approved; repository `almashdev/tokenrocket` exists (the existing brand repo, moved or created there).
- The Almash server is up, `tokenrocket` is in `infra/businesses.conf`, Cloudflare API token and account id stored (they are the only web deploy secrets), the Workers paid plan on, backup keys saved.
- AWS account with SES production access; the hub's Quo API key; the uptime monitor.

## Owner must click

| # | Step | When | Exact thing to click or type |
|---|---|---|---|
| H | Hosting secrets (owner rule 2026-11-13) | Before R1 deploy | Paste the Cloudflare API token and the Cloudflare account id once: they are the only deploy secrets (Claude stores them in the GitHub environment `production`). Switch on the Workers paid plan in the Cloudflare dashboard if it is not already on (browser; CarmaCars' Worker needs it). Nothing is asked if hub phase 0 already stored them. |
| 1 | Domain on Cloudflare | Before R1 deploy | Required for the Worker's custom domains. If `<tokenrocket domain>` is not yet on Cloudflare: at the registrar, change the nameservers to the two Cloudflare names Claude gives (registrar login is the owner's). Nothing to do if it is already on Cloudflare. |
| 2 | Search Console owner | R1 deploy day | Sign in to Google once in the browser Claude opens; Claude adds the Domain property `<tokenrocket domain>` (verified by a DNS TXT record Claude creates) and then the owner clicks Allow on the Admin > SEO "Connect Search Console" screen. Bing Webmaster Tools: click "Import from Google Search Console". |
| 3 | Resend fallback | R1 | If the brand has no Resend account: sign up (owner email, terms). Claude adds the domain, DNS records and the API key. |
| 4 | Stripe account | Before R2 | Create the TokenRocket Stripe account (legal entity, bank account, owner ID check, terms). Then sign in once in the browser Claude opens so Claude can create the restricted key and the webhook. |
| 5 | Crypto wallet (R4) | Before R4 | Give the receiving wallet addresses per chain (OPEN_QUESTIONS 2) by pasting them into Admin > Settings > Payments yourself; Claude never handles keys or seed phrases. |
| 6 | Google Business Profile | Optional | Skip by default: an online service with no storefront. If wanted, create it as a service-area business (the owner verifies by Google's video or postcard). |
| 7 | Social logins for the scheduler (R3) | R3 | Sign in to the X, Instagram, TikTok and LinkedIn business accounts once in the browser so Claude can connect the publishing apps. |
| A1 | D-U-N-S number for Almash Corp | Before R2a, once for every Almash app | On Apple's D-U-N-S lookup page, search the company's legal name and mailing address; if not found submit the form (free, up to 5 to 14 business days). Skip if already done for another Almash app. |
| A2 | Apple Developer Program (organisation) | Before R2a, once for every Almash app | Enrol as an Organization with the company Apple Account (two-factor on), D-U-N-S number, legal name, website; pay US$99 a year. Then, signed in, let Claude open the browser to create the `ca.tokenrocket.app` identifier (Associated Domains, Push), the APNs key and the App Store Connect API key (Admin). Download each `.p8` once into the password manager; Claude moves it into GitHub secrets. |
| A3 | Google Play Console (organisation) | Before R2a, once for every Almash app | Sign up as an organisation with the company Google account, D-U-N-S number, developer name `TokenRocket` for this app's listing, photo ID check; pay US$25 once. Then sign in once in the browser Claude opens so it can create the `TokenRocket` app, the upload service account and copy the signing certificate fingerprints. |
| A4 | Firebase project | Before R2a | Sign in with the company Google account in the browser Claude opens; Claude creates the `TokenRocket` project (Analytics off), the Android and Apple apps and the service account key. One click to accept Firebase terms if Google asks. |
| A5 | Store review | R2a | Approve the store listing text and screenshots Claude prepared (one Approve in Admin > Settings > Apps), then click Submit for review in App Store Connect and Send for review in Play Console if Claude cannot (browser). |

## Claude does

| Step | How |
|---|---|
| Database and app slot | `almash db create tokenrocket`; env file from `.env.example`; `HUB_*`, `SSO_AUDIENCE=tokenrocket`, `SESSION_SECRET` set; internal API key pair made with `almash secret new` and registered at the hub. |
| DNS and Worker | Through the Cloudflare API: the Worker `tokenrocket-prod` with `@` and `www` as its custom domains (created by the first deploy, `scripts/deploy/cloudflare.sh`, as CarmaCars), R2 buckets, KV, the D1 tag cache, the Email binding, `api.<tokenrocket domain>` (proxied A record to the database server) for the slim Supabase set, SSL Full (strict), visitor location headers on, one rate limit rule on sign-in paths. |
| Turnstile | Widget (secret as a Worker secret) for `<tokenrocket domain>` through the Cloudflare API; keys into the env file. |
| SES | Domain identity `<tokenrocket domain>` with DKIM and custom MAIL FROM `mail.<tokenrocket domain>` (records by Cloudflare API), configuration set `tokenrocket`, IAM user allowed to send only from `<tokenrocket domain>`, SNS topic for bounces and complaints to `https://<tokenrocket domain>/api/webhooks/ses`, daily cap setting. |
| Email aliases | Cloudflare Email Routing for the desks (hello@, bookings@ or projects@, billing@, privacy@) forwarding to the owner's inbox set in settings (never written in the repo). |
| Shared phone line | Register this business at the hub (`app.brand` row, its scripts tab), confirm `customers/lookup?phone=` is reachable from the hub, add `HUB_COMMS` signing keys. No Quo key lives here. |
| Analytics | First-party beacon only (no Google Analytics, no pixels by default). Cloudflare Web Analytics may be switched on in the dashboard by API for edge totals. |
| Search | Sitemap submitted, IndexNow key file at `/<key>.txt`, URL Inspection of key pages after deploy. |
| Stripe | Restricted key (only the permissions the code uses), webhook endpoint `https://<tokenrocket domain>/api/webhooks/stripe` with its signing secret, test mode first, Stripe Tax off (taxes are computed in the database). |
| Google OAuth client | One Google Cloud OAuth client for Search Console (and Google sign-in from its release), redirect URIs `https://<tokenrocket domain>/api/google/search-console/callback` and `https://api.<tokenrocket domain>/auth/v1/callback`. If Google requires the owner's account to accept terms, that is one click in the browser. |
| CI | `.github/workflows/ci.yml` from the kit, modelled on CarmaCars `ci.yml`; GitHub environment `production` with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as the only deploy secrets (plus the Supabase connection). |
| Google Business Profile | Not set up by default (OPEN_QUESTIONS 1 decides). |
| Meta app (R3) | Messenger and Instagram webhooks and publishing permissions for the TokenRocket pages. |
| Apps (R2a) | Android upload keystore generated on the server (`almash secret new`), its password and base64 file into GitHub secrets, a copy for the owner's password manager; GitHub variables `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256` and secrets for the App Store Connect API key, Play service account and Firebase files; `FCM_SERVICE_ACCOUNT` into the server env; App Store Connect and Play app records `TokenRocket` (bundle `ca.tokenrocket.app`, en-CA); listings, privacy labels, data safety, screenshots and the reviewer demo account on `example.test`; first `apps.yml` builds to TestFlight and Internal testing; `/.well-known` app-link files checked live. |
