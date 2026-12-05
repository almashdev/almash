# Owner steps for Almash (almash.ca and the hub)

Only the steps a person must do. Everything else is done by Claude once these are in place. Nothing here has been clicked yet: no accounts, DNS or GitHub settings were touched during the build.

| # | Where | Exact step | Needs your browser |
|---|---|---|---|
| 1 | GitHub | Connect the `almashdev/almash` repository (accept the organisation invite and install the Claude GitHub app on it) | yes |
| 2 | Domain registrar | If almash.ca is not on Cloudflare yet: change the two nameservers to the ones Claude gives you | yes, 2 minutes |
| 3 | AWS | Paste the Almash AWS admin key once (or create the account), then submit the SES production access form | yes, one form |
| 4 | Amazon SES | Paste the SES IAM access key as AWS_SES_ACCESS_KEY_ID and AWS_SES_SECRET_ACCESS_KEY (server-health alerts) | no |
| 5 | Quo | Paste the Quo API key of the Almash workspace (never the CarmaCars one) and tick (647) 575-3377 as the shared line (no new numbers; every brand uses it). Then in Quo (Almash workspace) > Settings > Webhooks add one webhook to https://hub.almash.ca/api/webhooks/quo for call and message events and put its signing secret in the hub env as `QUO_WEBHOOK_SECRET` | no |
| 6 | Hub | Open hub.almash.ca, set the break-glass password and its second factor, approve your own Admin membership | yes |
| 7 | Hub > Businesses | Press "New key" for Almash in each direction (Claude stores both; they are shown once) and set Almash to live | yes |
| 8 | Hub > Hiring > Roles | Open each of the two roles, press Edit, type Pay, Hours and Schedule, and confirm the countries people may apply from | yes |
| 9 | Almash site > Staff > Settings | Type the legal entity name and mailing address (marketing email stays off until both are set), the shared phone number to show, and the public contact email | yes |
| 10 | Google | Sign in when Claude asks, then press Connect Google Search Console | yes |
| 11 | Legal | Approve the privacy and terms wording once the lawyer has reviewed it (both pages are drafts) | no |
| 12 | Old site | After the new site is live: confirm the old Supabase scheduler and the sign-up trigger are switched off (Claude does it; you confirm the date), and that the Vercel project can be deleted | no |

Decisions waiting on you (the build used the default shown):

1. Applicant countries for the two Almash roles: Philippines for the assistant role; Canada and Philippines for Sales. Change in hub Hiring.
2. PiggyBank is listed on almash.ca with the other companies, as on the old site. Say if it should be hidden (one switch).
3. The brand name and address for the rental marketplace: shown as Ajar at ajar.rent.

## Added by the R48 port (2026-11-20)

| # | Where | Exact step | Needs your browser |
|---|---|---|---|
| 20 | Hub > Cards | CarmaCars card: ask CarmaCars Admin for a read-only API key, paste it once under Cards (stored sealed; shown never again) and set the CarmaCars summary address. This is an owner step; nothing reads CarmaCars until you do it | yes |
| 21 | Hub > Cards | PiggyBank card: say go and Claude makes the read key; its SHA-256 goes on the PiggyBank server as `HUB_READ_KEY_SHA256` and the key itself under Cards. TokenRocket needs no key (signed hub contract) | no |
| 22 | Cloudflare Turnstile | Put `TURNSTILE_SITE_KEY` (read at run time, no longer `NEXT_PUBLIC_`) and `TURNSTILE_SECRET_KEY` in the hub and almash.ca server env. In production a form without the secret is refused | no |
| 23 | Mail | Publish SPF, DKIM, DMARC for almash.ca (Claude does it by API once the Cloudflare sign-in exists). BIMI needs a Verified Mark Certificate and a registered trademark; until then publish the BIMI record without `a=` | yes |
