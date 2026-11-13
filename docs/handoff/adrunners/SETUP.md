# AdRunners setup

Everything the build needs from outside services. Rule: Claude does every step it can; the owner clicks only where a
person must accept terms, pay, prove identity, set a password or own a sign-in. Steps that need the owner's laptop or
browser on are marked (browser).

## Owner must click

**Hosting (owner rule 2026-11-13).** No Vercel. The site is a Cloudflare Worker, as CarmaCars. The only deploy secrets are the Cloudflare API token (`CLOUDFLARE_API_TOKEN`: Workers, R2, KV, D1, Zone DNS, Turnstile and Email edit) and the Cloudflare account id (`CLOUDFLARE_ACCOUNT_ID`). Claude stores both in the GitHub environment `production` once you paste them; if the Almash token from hub phase 0 already covers them, nothing is asked. The Workers paid plan (US$5 a month for the whole Cloudflare account, shared by every Almash Worker) is switched on once in the Cloudflare dashboard (browser) if it is not already: CarmaCars' Worker needs it for its 30 s CPU limit. Everything else is read from settings at deploy time.

1. **Domain.** Confirm the domain (OPEN_QUESTIONS.md 1) and keep it renewed. The domain must be on Cloudflare (Worker custom domains need it). If it is not yet, at the registrar change the two nameservers to the ones Claude gives you (browser, 2 minutes). That one change lets Claude make every record below by API, including the Worker's custom domains. Records Claude makes:
   - `@` and `www`: Worker custom domains, created by the first Worker deploy (`wrangler.jsonc` `routes`), not A records
   - `api` A (proxied) to the database server (Auth, REST, Storage only)
   - three SES DKIM CNAMEs `<token>._domainkey` (values from SES)
   - `mail` MX `feedback-smtp.<SES region>.amazonses.com` (priority 10) and `mail` TXT `v=spf1 include:amazonses.com ~all` (custom MAIL FROM)
   - `_dmarc` TXT `v=DMARC1; p=quarantine; rua=mailto:<dmarc address>`
   - Resend fallback records as Resend shows them (`resend._domainkey` TXT, `send` MX and TXT)
   - `@` TXT `google-site-verification=<token>` (Search Console)
2. **Stripe.** Sign in or create the AdRunners Stripe account (one account per business), accept the terms, enter the business details and the payout bank account (browser). Turn on cards and pre-authorized debit (Canadian bank debit) for repeat advertisers who choose monthly debit (R4). Then create one restricted key with write access to Checkout Sessions, Payment Intents, Refunds, Customers, Products and Prices, Tax Rates and Webhook Endpoints, and paste it once where Claude asks.
3. **Amazon SES.** Nothing per business if the Almash AWS admin key was already pasted at hub phase 3. If not: create the AWS account or an IAM admin key and paste it once; submit the SES production access form (browser, one form). Claude deletes the admin key after making the per-business user.
4. **Resend (fallback email).** Paste the API key of the existing AdRunners Resend account (or create a free one).
5. **Google sign-ins (browser, once for Almash).** Sign in to Google when Claude asks, so it can create the Google Cloud OAuth client (Search Console, Business Profile reviews, customer Google sign-in) and the Maps key. If Google asks for a billing account for Maps, add a card (the daily caps keep it inside the free allowance).
6. **Search Console.** In AdRunners Admin > Marketing > SEO, click Connect Google Search Console with the Google account that owns the property (browser, one click after Claude verifies the domain by DNS).
7. **Google Business Profile.** Create or claim the AdRunners profile as a service-area business and verify it (video or postcard). Then click Connect Google in Admin > Settings > Reviews (browser).
8. **Hub sign-in.** Open the hub and approve your own AdRunners Admin membership if asked; set the break-glass password and its second factor for AdRunners (browser).
9. **Legal.** Approve the privacy and terms wording once the lawyer has reviewed it (one Approve click in Admin > Settings > Terms).

Apps (owner rule, BUILD_PLAN R2a):

A1. **D-U-N-S number for Almash Corp** (Before R2a, once for every Almash app). On Apple's D-U-N-S lookup page, search the company's legal name and mailing address; if not found submit the form (free, up to 5 to 14 business days). Skip if already done for another Almash app.
A2. **Apple Developer Program (organisation)** (Before R2a, once for every Almash app). Enrol as an Organization with the company Apple Account (two-factor on), D-U-N-S number, legal name, website; pay US$99 a year. Then, signed in, let Claude open the browser to create the `ca.adrunners.app` identifier (Associated Domains, Push), the APNs key and the App Store Connect API key (Admin). Download each `.p8` once into the password manager; Claude moves it into GitHub secrets.
A3. **Google Play Console (organisation)** (Before R2a, once for every Almash app). Sign up as an organisation with the company Google account, D-U-N-S number, developer name `AdRunners` for this app's listing, photo ID check; pay US$25 once. Then sign in once in the browser Claude opens so it can create the `AdRunners` app, the upload service account and copy the signing certificate fingerprints.
A4. **Firebase project** (Before R2a). Sign in with the company Google account in the browser Claude opens; Claude creates the `AdRunners` project (Analytics off), the Android and Apple apps and the service account key. One click to accept Firebase terms if Google asks.
A5. **Store review** (R2a). Approve the store listing text and screenshots Claude prepared (one Approve in Admin > Settings > Apps), then click Submit for review in App Store Connect and Send for review in Play Console if Claude cannot (browser).

## Claude does

1. Server: `almash db create adrunners`, roles `adr_*`, network, slim Supabase (Auth, REST, Storage) with a business-only JWT secret, env file `/opt/almash/env/adrunners.env`, Caddy route for `api.<domain>` only, backups and the restore test. The web app does not run on this server.
2. Cloudflare (API token and account id from hub phase 0): zone, the Worker `adrunners-prod` with its custom domains, R2 buckets, KV, the D1 tag cache and the Email binding (`scripts/deploy/cloudflare.sh`), every DNS record above, SSL Full (strict), Turnstile widget (site key public, secret as a Worker secret), one rate-limit rule on sign-in paths, zone analytics read by the cf-analytics job.
3. GitHub: repo `almashdev/adrunners` (once the org exists), environment `production` with its secrets, secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (the web deploy is `scripts/deploy/cloudflare.sh`, modelled on CarmaCars `ci.yml`), a deploy key limited to `almash migrate adrunners` for migrations only, the kit tag pinned.
4. Stripe by API with the restricted key: webhook endpoint `https://<adrunners domain>/api/webhooks/stripe` (payment, refund, dispute events) and its signing secret, tax rates (HST and the province rates needed), test-mode fixtures for CI.
5. SES: domain identity with DKIM, custom MAIL FROM `mail.<adrunners domain>`, configuration set, IAM user allowed to send only from `<adrunners domain>`, SNS topic to `https://<adrunners domain>/api/webhooks/ses`, daily caps as settings. Resend domain verified as the fallback.
6. Quo and the shared line: Nothing. The hub owns the shared line and the Quo key; this business only talks to the hub.
7. Hub: Register `adrunners` on the hub Businesses page: role map, service keys `hub-to-adrunners` and `adrunners-to-hub` (made by `almash secret new`), comms number link to the shared line.
8. Search Console: DNS verification, sitemap submitted, IndexNow key file served, daily sync on the minute tick, URL Inspection of the key pages.
9. Analytics: nothing to sign up. The first-party beacon (`/api/t`) feeds live visitors, signals and lead scores; Cloudflare zone analytics are read by API. No third-party trackers.
10. Google Business Profile: profile text, categories, service areas, hours and photos prepared for the owner to paste or set by API after verification; review sync connected after step 7 above.
11. Uptime monitor entry for `https://<adrunners domain>/api/health`, owner-steps annotation on every deploy listing anything still waiting on the owner.
12. Maps: key restricted to the domain and the Places and Geocoding APIs, daily caps per SKU (inventory row "Google Maps daily caps").
13. AI (from R5): Workers AI through the same Cloudflare account and token (scope added by API), budget per feature as settings.
14. Apps (R2a): Android upload keystore generated on the server (`almash secret new`), its password and base64 file into GitHub secrets, a copy for the owner's password manager; GitHub variables `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256` and secrets for the App Store Connect API key, Play service account and Firebase files; `FCM_SERVICE_ACCOUNT` as a Worker secret; App Store Connect and Play app records `AdRunners` (bundle `ca.adrunners.app`, en-CA); listings, privacy labels, data safety, screenshots and the reviewer demo account on `example.test`; first `apps.yml` builds to TestFlight and Internal testing; `/.well-known` app-link files checked live.
