# Brand setup matrix: admin tasks on every Almash build (REQ-109, CarmaCars REQ-1183)

Owner, Dec 15: "All the miscellaneous admin tasks, like submitting to indexing pages and creating ChatGPT business profiles and Google business profiles and creating emails, notifications, text, aliases, and other marketing stuff. I feel like it's only been done for Karma Cars and not all the Almash builds. It should be done for everything."

Checked Dec 20 2026 from the repositories (each brand's `origin/main`) and the GitHub Actions logs of this repo. The live sites, DNS and the Google, Bing, Apple and OpenAI consoles cannot be reached from the build machine, so a cell that needs a console or a live lookup says **Check needed** with what to check. Nothing here is guessed.

Cell words: **Done** (evidence named), **Code done** (the site has it; a server value or a console step is still open), **N/A** (why), **Owner click** (the exact click), **Check needed** (what to look at), **Gap** (code to build; queued as a task, not an owner step).

## The matrix

| Task | almash.ca | Ajar | Boook | BuyBack | CleanGuys | Zillions | AdRunners | TokenRocket | PiggyBank |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 Search Console property and sitemap | Partly [1a] | Partly [1a] | Partly [1a] | Owner click [1b] | Partly [1a] | Partly [1a] | Owner click [1b] | Owner click [1b] | Check needed [1c] |
| 2 IndexNow | Code done [2b] | Code done [2a] | Code done [2a] | Code done [2a] | Code done [2a] | Code done [2a] | Code done [2a] | Code done [2a] | Code done [2a] |
| 3 Bing Webmaster | Owner click [3] | Owner click [3] | Owner click [3] | Owner click [3] | Owner click [3] | Owner click [3] | Owner click [3] | Owner click [3] | Owner click [3] |
| 4 Google Business Profile | N/A [4a] | N/A [4a] | Owner click [4b] | Owner click [4b] | Owner click [4b] | Owner click [4b] | Owner click [4b] | N/A [4a] | N/A [4a] |
| 5 ChatGPT business presence | Owner click [5] | Owner click [5] | Owner click [5] | Owner click [5] | Owner click [5] | Owner click [5] | Owner click [5] | Owner click [5] | Owner click [5] |
| 6 Apple Business Connect | Owner click [6] | Owner click [6] | Owner click [6] | Owner click [6] | Owner click [6] | Owner click [6] | Owner click [6] | Owner click [6] | Owner click [6] |
| 7 Email aliases (forwarding) | Check needed [7a] | Done [7b] | Done [7c] | Owner click [7d] | Done [7b] | Done [7b] | Owner click [7d] | Owner click [7d] | Check needed [7e] |
| 8 SES domain (DKIM, MAIL FROM, DMARC) | Done, verify [8a] | Done, verify [8a] | Done, verify [8a] | Done, verify [8a] | Done, verify [8a] | Done, verify [8a] | Done, verify [8a] | Done, verify [8a] | Check needed [8b] |
| 9 Notifications (every email mapped) | Done [9] | Done [9] | Done [9] | Done [9] | Done [9] | Done [9] | Done [9] | Done [9] | Done [9] |
| 10 SMS and texts | Code done [10a] | Code done [10b] | Code done [10b] | Code done [10b] | Code done [10b] | Code done [10b] | Code done [10b] | N/A [10c] | N/A [10d] |
| 11 Social profiles | Check needed [11a] | Owner click [11b] | Owner click [11b] | Owner click [11b] | Gap [11c] | Owner click [11b] | Owner click [11b] | Owner click [11b] | Owner click [11d] |
| 12 llms.txt | Done [12] | Done [12] | Done [12] | Done [12] | Done [12] | Done [12] | Done [12] | Done [12] | Done [12] |

## Evidence and what each note means

**[1a] Search Console, partly.** The Google verification TXT record was added by this repo's `dns-txt` workflow on Dec 6: almash.ca (run 47633732859), zillions.ink (47633841206), cleanguys.ca (47633933960), ajar.rent (47634143753), boook.ca (47634250277). Every brand has the Connect and daily sync code (Ajar `src/app/api/google/search-console/*`, Boook `src/app/admin/seo/*`, CleanGuys `src/app/staff/seo/*`, Zillions `src/app/admin/seo/*`, almash.ca `site/src/app/staff/seo/*`). Check needed: in Search Console (signed in as info@almash.ca) the Domain property shows Verified and Sitemaps shows `https://<domain>/sitemap.xml` with status Success; the brand's Admin > SEO page shows Connected with a last sync date.

**[1b] Search Console, not started.** No `dns-txt` run for buybackprogram.ca, adrunners.ca or tokenrocket.ca. Owner click: Search Console > Add property > Domain > type the domain > Continue, then copy the TXT value into the project thread; Claude adds it with the `dns-txt` workflow, then the owner presses Verify, and finally Allow on the brand's Admin > SEO "Connect Search Console" screen. tokenrocket.ca also waits on REQ-034 (its nameservers).

**[1c] PiggyBank Search Console.** The code is there (`src/app/admin/seo/connect`, `callback`); PiggyBank runs on its own accounts, so no Almash workflow touches it. Check needed: the PiggyBank Google account has a verified property and a submitted sitemap.

**[2a] IndexNow, code done.** Each brand queues changed pages and posts them on the tick (for example Ajar `src/server/jobs/tick.ts` job `indexnow`, table `app.indexnow_queue`; PiggyBank serves `/indexnow.txt`, docs/KNOWLEDGE_BASE.md). Check needed: the server env has `INDEXNOW_KEY` (without it Ajar's job logs the outcome "no key"); Admin > Health or `app.job_run` shows outcome "sent 200" or "sent 202".

**[2b] almash.ca IndexNow, built.** Migration site 0027 makes the site's own public key (served at /indexnow.txt); the hourly tick job `indexnow` announces new and changed sitemap pages (`site/src/server/tick.ts`). No owner step.

**[3] Bing Webmaster.** Every brand serves `BingSiteAuth.xml` from `src/app/api/site-verification/[file]/route.ts` when `BING_SITE_AUTH` is set, but no submission is on record anywhere. Owner click (once per property, after its Search Console property is verified): bing.com/webmasters, sign in with the brand's account (info@almash.ca for Almash brands, PiggyBank's own for PiggyBank) > Add site > Import from Google Search Console > Allow > select the property > Import. Bing then reads the sitemap and accepts IndexNow.

**[4a] Google Business Profile, not applicable.** SETUP files: almash.ca has no customer-facing location (docs/handoff/almash/SETUP.md step 7), Ajar is an online marketplace with no storefront (ajar docs/handoff/SETUP.md row 6), TokenRocket is an online service (tokenrocket.ca docs/handoff/SETUP.md row 6, and its CLAUDE.md: not a local business), PiggyBank is an online brand (piggybank docs/handoff/SETUP.md).

**[4b] Google Business Profile, owner click.** Each SETUP says create or claim the profile as a service-area business (Boook row 7, BuyBack, CleanGuys, Zillions, AdRunners step 7). No profile is on record. Owner click: business.google.com > Add business > name, category, service area (GTA cities), no street address shown > Verify (Google asks for a video or a postcard; that step is the owner's). Then Admin > Settings > Reviews > Connect Google in the brand's portal. Claude fills categories, hours, links and photos after verification.

**[5] ChatGPT business presence.** Almash REQ-025 is in progress with no proof. The Dec 14 owner steps note (project file audit/owner-steps-2026-12-14.md, item 13) records the CarmaCars flow as: sign in to the ChatGPT business hub, press Claim, add the TXT record. Check needed first: the exact claim flow for each brand name (it was not opened from this machine). Owner click per brand: sign in with the brand's account, search the brand, press Claim, paste the TXT value into the project thread so Claude adds it with `dns-txt`. Each `llms.txt` and the Organization JSON-LD already carry the matching name and site (row 12).

**[6] Apple Business Connect.** Listed as a port step (docs/almash-port/PORT_BRIEF.md item 13, with BIMI and Branded Mail); nothing is on record. Owner click: businessconnect.apple.com, sign in with the Almash Apple account (PiggyBank with its own) > Add a brand > the brand's legal name and domain > verify the company (Apple may ask for documents). Branded Mail (logo in Apple Mail) follows once DMARC is at quarantine (REQ-009).

**[7a] almash.ca aliases.** almash.ca keeps Google Workspace mail, so its desks are Workspace aliases of info@ (docs/server/brand-email.md step 1); the routing run skipped it on purpose (run 47756257061: "almash.ca: skipped (Google Workspace owns its mail)"). Check needed: Google Admin > Users > info@almash.ca > Alternate email addresses lists hello@, support@, billing@ and privacy@.

**[7b] Done.** `email-routing` workflow run 47756257061 (Dec 7) added hello@, support@, billing@ and privacy@ for zillions.ink, cleanguys.ca and ajar.rent, all forwarding to info@almash.ca.

**[7c] Done.** Run 47755936636 (Dec 7): hello@, support@, billing@ and privacy@ boook.ca "already there".

**[7d] Owner click.** Run 47755936636 (Dec 7) ended "could not enable routing" for adrunners.ca, tokenrocket.ca and buybackprogram.ca (the zone likely still has another mail host's MX records, or for tokenrocket.ca the zone is not active, REQ-034). Owner click: Cloudflare (Almash account) > the domain > Email > Email Routing > Get started > Add records and enable (accept removing the old MX records if Cloudflare asks). Then Claude runs `email-routing` again for those three domains.

**[7e] PiggyBank aliases.** PiggyBank is standalone (own server and accounts); nothing in either repo records its inbound mail. Check needed: PiggyBank's DNS has MX records and its contact address receives mail.

**[8a] SES, done and to verify.** The `ses-dns` workflow run 47754297897 (Dec 7) found every record in place for almash.ca, zillions.ink, cleanguys.ca, adrunners.ca, tokenrocket.ca, ajar.rent, boook.ca and buybackprogram.ca: 3 DKIM CNAMEs, MAIL FROM MX and TXT, DMARC (tokens in infra/server/ses-dns.conf). `ses-env` run 47760103299 succeeded. Check needed: AWS (Almash account, ca-central-1) > SES > Identities shows each domain Verified with DKIM Successful. REQ-093's Proof line still says the identities are not created; that line is older than these runs and is corrected in this commit.

**[8b] PiggyBank SES.** Its own AWS account (piggybank docs/KNOWLEDGE_BASE.md: SES for everything but marketing). Check needed: SES > Identities in the PiggyBank account shows its domain Verified.

**[9] Notifications, done.** Every repo has `docs/notifications/registry.md`, and the kit's `check-notification-registry` (REQ-030) fails CI when an email code is not listed. Brand DB suites test the matrix (for example Ajar db/tests/99_notification_matrix.sql).

**[10a] almash.ca texts, code done.** The hub owns the shared Quo line: hub/src/app/api/webhooks/quo/route.ts, hub/src/app/internal/v1/comms/text/route.ts, hub/src/app/(portal)/(skeleton)/phone/page.tsx. Check needed: the hub env has the Quo key and the Quo webhook points at the hub.

**[10b] Brand texts, code done.** Each sends through the hub's comms/text route: Ajar src/server/jobs/tick.ts (job texts), Boook and Zillions src/integrations/hub-text, BuyBack src/server/texts.ts, CleanGuys src/server/tick.ts, AdRunners src/integrations/hub-comms. Live once [10a] is live.

**[10c] TokenRocket, not applicable.** Owner decision 2026-11-15: no phone line, no texts (tokenrocket.ca CLAUDE.md, migration 0030).

**[10d] PiggyBank, not applicable.** Telegram is its channel; no calls or texts (piggybank CLAUDE.md, Phone and messages).

**[11a] almash.ca social.** No social profile list or plan in site/ or hub/ (`git grep sameAs` finds only the job posting markup). Check needed: whether Almash Corp has company pages (LinkedIn first) to list as `sameAs`.

**[11b] Social profiles, owner click.** The social plan and post tables are built (Ajar migration 0074, Boook 0042, BuyBack 0043, Zillions 0053, AdRunners 0035, TokenRocket 0033), but REQ-008 (accounts on Instagram, TikTok, Facebook and WhatsApp) has no proof of any account. Owner click per brand: create the Instagram and Facebook page in Meta Business Suite with the brand's desk address (hello@<domain>), then TikTok with the same address; send the handles in the project thread. Claude then adds them to `sameAs` and connects the posting.

**[11c] CleanGuys social, gap.** No social plan code in cleanguys (`git grep -E "social|sameAs" origin/main -- src` finds nothing). Build: wire the kit social plan as on the other brands (task, no owner step); accounts as [11b].

**[11d] PiggyBank social.** Social tables and inbox exist (migrations 0033_social, 0035_social_media_attribution_inbox). Owner click: create the accounts with PiggyBank's own email (never an Almash account) and send the handles.

**[12] llms.txt, done.** Route files: almash.ca site/src/app/llms.txt and llms-full.txt; Ajar, BuyBack, CleanGuys, Zillions, AdRunners src/app/llms.txt; Boook, TokenRocket, PiggyBank src/app/llms.txt and llms-full.txt.

## Owner click list (one page)

Do these in the Almash Chrome profile (info@almash.ca) unless the line says PiggyBank. Claude does everything after each click.

0. **Domains** (checked Dec 25 2026): register buybackprogram.ca, it has no owner today; at the registrar of tokenrocket.ca set the two Cloudflare name servers, it has none today; choose and buy a name for AdRunners, adrunners.ca belongs to someone else.
1. **Cloudflare Email Routing** (3 domains): Cloudflare > adrunners.ca > Email > Email Routing > Get started > Enable. Same for buybackprogram.ca and tokenrocket.ca (tokenrocket.ca first needs its nameservers, REQ-034). Then say "done" in the thread.
2. **Search Console** (3 domains): search.google.com/search-console > Add property > Domain > buybackprogram.ca > Continue > paste the TXT value in the thread. Same for adrunners.ca and tokenrocket.ca. Press Verify after Claude says the record is in. Then Allow on each brand's Admin > SEO > Connect Search Console.
3. **Bing Webmaster** (all 9 sites): bing.com/webmasters > Add site > Import from Google Search Console > Allow > select all properties > Import. PiggyBank: the same with its own Google account.
4. **Google Business Profile** (Boook, BuyBack, CleanGuys, Zillions, AdRunners): business.google.com > Add business > service-area business > Verify by video or postcard. Then Admin > Settings > Reviews > Connect Google in each portal.
5. **ChatGPT business presence** (9 sites): sign in to the ChatGPT business hub, search each brand, press Claim, paste the TXT value in the thread.
6. **Apple Business Connect** (Almash Apple account for 8 brands and almash.ca; PiggyBank's own account): Add a brand > legal name and domain > verify the company.
7. **Social accounts** (each brand; PiggyBank with its own email): Meta Business Suite > Create Instagram and Facebook page with hello@<domain>; TikTok with the same address; send the handles.
8. **Look and confirm** (no change, 2 minutes): AWS SES > Identities shows the 8 domains Verified; Google Admin > info@almash.ca > Alternate emails lists hello@, support@, billing@, privacy@ almash.ca.

## Claude's own follow-ups (no owner step)

- CleanGuys: wire the kit social plan ([11c]).
- After clicks 1 and 2: run `email-routing` and `dns-txt` for the named domains and update this file with the run ids.
- Each brand server: confirm `INDEXNOW_KEY` and `BING_SITE_AUTH` are set (server env, never in the repo) and record the first "sent 200" outcome.
