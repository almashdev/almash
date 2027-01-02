# Almash setup

Everything the build needs from outside services. Rule: Claude does every step it can; the owner clicks only where a
person must accept terms, pay, prove identity, set a password or own a sign-in. Steps that need the owner's laptop or
browser on are marked (browser).

## Owner must click

1. **Domain.** Keep `almash.ca` registered and renewed. If the domain is not on Cloudflare yet, at the registrar change the two nameservers to the ones Claude gives you (browser, 2 minutes). That one change lets Claude make every record below by API. Only if you keep DNS at the registrar, add these records yourself:
   - `@` A (proxied) to the server
   - `www` CNAME to `almash.ca` (proxied)
   - three SES DKIM CNAMEs `<token>._domainkey` (values from SES)
   - `mail` MX `feedback-smtp.<SES region>.amazonses.com` (priority 10) and `mail` TXT `v=spf1 include:amazonses.com ~all` (custom MAIL FROM)
   - `_dmarc` TXT `v=DMARC1; p=quarantine; rua=mailto:<dmarc address>`
   - Resend fallback records as Resend shows them (`resend._domainkey` TXT, `send` MX and TXT)
   - `@` TXT `google-site-verification=<token>` (Search Console)
2. **Stripe.** Skip for now.
3. **Amazon SES.** Nothing per business if the Almash AWS admin key was already pasted at hub phase 3. If not: create the AWS account or an IAM admin key and paste it once; submit the SES production access form (browser, one form). Claude deletes the admin key after making the per-business user.
4. **Resend (fallback email).** Paste the API key of the existing Almash Resend account.
5. **Google sign-ins (browser, once for Almash).** Sign in to Google when Claude asks, so it can create the Google Cloud OAuth client (Search Console, Business Profile reviews) and the Maps key. If Google asks for a billing account for Maps, add a card (the daily caps keep it inside the free allowance).
6. **Search Console.** In Almash Admin > Marketing > SEO, click Connect Google Search Console with the Google account that owns the property (browser, one click after Claude verifies the domain by DNS).
7. **Google Business Profile.** Optional and skipped by default: the parent company has no customer-facing location. Say if you want one. Then click Connect Google in Admin > Settings > Reviews (browser).
8. **Hub sign-in.** Open the hub and approve your own Almash Admin membership if asked; set the break-glass password and its second factor for Almash (browser).
9. **Legal.** Approve the privacy and terms wording once the lawyer has reviewed it (one Approve click in Admin > Settings > Terms).
10. **Quo.** Make an API key in the Almash workspace (never the CarmaCars one) and paste it on hub.almash.ca, Phone, Add the Quo key. The number is set; the hub checks the account and makes its webhook by itself.
11. **Apple Developer account (browser, once for every Almash business).** Enrol Almash Corp in the Apple Developer Program as an organisation (needs the company's D-U-N-S number; request it free from Apple's D-U-N-S lookup if Almash Corp has none), pay the yearly fee, accept the agreements. Then add Claude's App Store Connect API key when asked (Users and Access > Integrations > Generate, role App Manager). Skip if another Almash business already did it. PiggyBank never uses this account.
12. **Google Play Console (browser, once for every Almash business).** Create the Almash Corp organisation developer account (one-time fee, identity and D-U-N-S check), then invite the service account Claude gives you with the Release manager permission. Skip if already done.
13. **Almash app records (browser, 2 clicks).** Approve the App Store Connect app record and the Play Console app Claude creates for Almash, and submit each for review when Claude says the listing is ready (R2b).

## Claude does

1. Server: `almash db create almash`, roles `alm_*`, network, no Supabase services, env file `/opt/almash/env/almash.env`, Caddy site file, backups and the restore test.
2. Cloudflare (API token from hub phase 0): zone, every DNS record above, SSL Full (strict), Turnstile widget (site key public, secret on the server), one rate-limit rule on sign-in paths, zone analytics read by the cf-analytics job.
3. GitHub: repo `almashdev/almash` (once the org exists), environment `production` with its secrets, deploy key limited to `almash deploy almash`, the kit tag pinned.
4. Stripe by API with the restricted key: webhook endpoint `https://almash.ca/api/webhooks/stripe` (payment, refund, dispute events) and its signing secret, tax rates (HST and the province rates needed), test-mode fixtures for CI. (Skipped for the site.)
5. SES: domain identity with DKIM, custom MAIL FROM `mail.almash.ca`, configuration set, IAM user allowed to send only from `almash.ca`, SNS topic to `https://almash.ca/api/webhooks/ses`, daily caps as settings. Resend domain verified as the fallback.
6. Quo and the shared line: webhook at the hub, signature secret stored, number registered as the shared line in `hub.comms_line`, every business linked to it, STOP and quiet hours rules on.
7. Hub: Register the site on the hub Businesses page and store the service keys (shown once) in the server env.
8. Search Console: DNS verification, sitemap submitted, IndexNow key file served, daily sync on the minute tick, URL Inspection of the key pages.
9. Analytics: nothing to sign up. The first-party beacon (`/api/t`) feeds live visitors, signals and lead scores; Cloudflare zone analytics are read by API. No third-party trackers.
10. Google Business Profile: profile text, categories, service areas, hours and photos prepared for the owner to paste or set by API after verification; review sync connected after step 7 above.
11. Uptime monitor entry for `https://almash.ca/api/health`, owner-steps annotation on every deploy listing anything still waiting on the owner.
12. Maps: key restricted to the domain and the Places and Geocoding APIs, daily caps per SKU (inventory row "Google Maps daily caps").
13. AI (from R5): Workers AI through the same Cloudflare account and token (scope added by API), budget per feature as settings.
14. Apps (R2b): Firebase project for Almash under the Almash Google account, Android and iOS apps registered, service account for push (`FCM_SERVICE_ACCOUNT` on the server), Android upload key generated and stored as a GitHub secret, App Store Connect API key and Play service account stored as GitHub secrets, repository variables `APP_APPLE_TEAM_ID` and `APP_ANDROID_CERT_SHA256` (they switch on the deep-link files), bundle and package id from the domain, app records, store listing text and screenshots, privacy labels and data safety answers, a reviewer demo account on `example.test`, first Internal testing and TestFlight builds.
