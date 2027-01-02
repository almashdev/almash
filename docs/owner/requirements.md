# Owner requirements (Almash and all businesses): standing rules

Every item below is a standing rule from the owner for the Almash businesses. It stays in force until the owner removes or changes it. Each item has an ID (REQ-###), a status (done, in progress, not started), the owner's own words, the date first asked, the rule, a Proof line and a "Done when" line. CarmaCars-only requirements live in the CarmaCars repo (docs/owner/requirements.md there); never copy Almash plans into CarmaCars material.

How to use this file:
- Read it before any work in this repo (CLAUDE.md).
- Add any new owner instruction here BEFORE work on it starts. Update status and proof in the same commit as the work.
- Every helper brief quotes the relevant items verbatim. Commit messages name the REQ ids.
- Status "done" needs a Proof and a Test (a test file or node check; `Test: GAP` records a missing test).
- Every CarmaCars upgrade and fix is ported to every Almash build (REQ-001).
- Every feature ships with its emails and notifications for every portal type it touches, smooth buttons, no squished text, and the existing design kit look.

`scripts/check-requirements.mjs` (run in CI) fails if this file is missing, an item lacks ID, Status or Done when, or a done item lacks Proof or Test. `node scripts/check-requirements.mjs --export` rewrites docs/owner/requirements.json (the weekly Admin call deck reads it).

## 1. All businesses

### REQ-001 Every CarmaCars upgrade is ported to every Almash build
- Status: joined
- Joined: REQ-150 (Jan 2 2027): docs/almash-port/carry-over.json is the one list of every CarmaCars change for each business
- Proof: branch/PR: R48 port PRs: zillions #26, ajar #1, cleanguys #18, buyback #4, boook #20, tokenrocket #17, hub #20, piggybank #1 (not merged to main); R49 and R50 ports not started
- Test: to be added with the work
- Asked: Nov 20 10:52, Nov 26 05:30
- Owner: "all of this gets done across ALL businesses": everything, not one item
- Owner (Nov 28 18:52, chat turn 6841): "For the Almash builds, just copy the relevant code. Don't build from scratch."
- Added Rule: a port copies the CarmaCars code and its tests and changes only names, branding, the business's words and data. No CarmaCars name or car wording stays where a user sees it.
- Rule: Every CarmaCars upgrade and fix (R48, R49, R50, hotfixes, R51) is ported to every Almash business build (CleanGuys, Zillions, Ajar, BuyBack, Boook, AdRunners, PiggyBank, TokenRocket, hub), one combined port release per brand, each brand in its own project. Widgets, reels, countdown, games and trackers apply to all businesses. Each CarmaCars release closes with the port list for the brands.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 and Nov 13
- Owner (Dec 4 audit): "I want you to use what you built with Karma Cars to make everything better and to implement all the cool features that we've done with Karma Cars that are relevant to each business, and not just copy Karma Cars" / "Signals, leads. Just the building and layout of different pages. Usability. Speed. Security. The structure with the server and stuff. And way more." / "Yes, using the code from carmacars is 100% okay." / "It should include all of the processes from start to finish that we have implemented with karmacars.ca, such as the emails, SEO, Search Console, server, sign-ins, notifications, reviews, portals ... the self-healing stuff, the lead stuff, the games. The phone number stuff for salespeople. The integration with the phone software."
- Added Rule (Dec 4 audit): Port CarmaCars features into every build, adapted, by copying code. Each build gets every relevant CarmaCars feature, copied from the CarmaCars code and adapted to the business (not a car rental clone). "Games" means public prize games for leads, not staff games. Keep a feature catalog per business.
- Done when: Each brand has a merged port of the latest CarmaCars release and a docs/almash-port ledger line per feature.
- Added Done when (Dec 4 audit): each repo has a catalog with each CarmaCars feature marked ported or not relevant, and the ported ones pass tests.

### REQ-002 Brand port map (what each brand gets)
- Status: joined
- Joined: REQ-150 (Jan 2 2027): docs/almash-port/carry-over.json is the one list of every CarmaCars change for each business
- Proof: branch/PR: Same PRs as REQ-001
- Test: to be added with the work
- Asked: Nov 20 10:52 to 10:59
- Owner: "BuyBack (buybackprogram) = PHONES buyback, not vehicles"; "Ajar = P2P rental marketplace for EVERY product (not just cars)"; "Boook = RENTAL: short-term stays + rental management"
- Rule: Every brand: perf and loading skeletons, motion kit, tips, local accounting, comms fallbacks, hiring and onboarding, guides accuracy gate, evidence per fee and dispute kit where fees exist, SEO and lead source, social automation, native app. Rental/vehicle brands add renders, drive-off, normalisation, agreement charges, trackers, extensions, debit deposits, 30-day deposit hold. Service brands (CleanGuys, Zillions) add evidence per fee and contractor recruiting. BuyBack gets device grading evidence and payout dispute kit, not car features. Boook gets deposits, extensions, property charges, owner payouts, listing photo standardisation. Ajar gets the generic rental set with category-specific charges, taxonomy normalisation and photo standardisation for every category. CarmaCars-only (not ported): owner splits and shareholder 90%, Max and Karan terms, CC-10478, Blind Spot specifics.
- Done when: Each brand has the set listed for it, nothing from the CarmaCars-only list.

### REQ-003 Separate developer account and native app per brand
- Status: not started
- Proof: branch/PR: owner steps: Apple Developer, Google Play (docs/handoff)
- Test: to be added with the work
- Asked: Nov 20 10:59
- Owner: "every other brand gets its own native app, published under a SEPARATE developer account (not CarmaCars' 18122211 Canada Inc. account)"
- Rule: Expo / React Native apps, not web wrappers, one Apple org enrolment (own D-U-N-S), one Google Play org account and Firebase for the new Almash Corp (the owner renames the current Almash Corp to its number, then forms or repurposes the new Almash Corp, which owns servers, domains and Stripe).
- Done when: Each brand app builds in CI under the Almash developer accounts.

### REQ-004 Almash server, Cloudflare and keys
- Status: done
- Proof: Checked Dec 25 2026: both are deployed to the Almash server by .github/workflows/ci.yml through infra/ci/deploy-app.sh with each app's own SSH key: almash.ca in run 51457682926 (Dec 23), hub.almash.ca in run 51705660236 (Dec 25). Both names are in infra/server/live, which server-health watches every 15 minutes. PiggyBank's own server is part of REQ-007.
- Test: the deploy job's live check (the server answers ok for the name before the run passes) and .github/workflows/server-health.yml
- Asked: Nov 21 to Nov 24
- Owner: "Find servers for PiggyBank and Almash"
- Rule: Almash runs on its own server (OVH; Black Friday price ends Dec 1), Cloudflare in front, keys and GitHub token stored as secrets; deploys go by SSH with each app's own key.
- Owner (Nov 21 about 06:00 to 11:00, chat turns 5784, 5801, 5803, 5816, added Nov 29 audit; date inferred): "You also have to find me a server to buy for piggy bank as well as Almash" / "Vps1 definitely won't work, we're going to have traffic and there's numerous apps and websites and all with backends" / "the Almash server obviously needs to be bigger than the carmacars one. Figure out how big it needs to be though and pick one" / "Ideally I don't want to be spending that much per month, but you tell me." / "If u can't check availability then u haven't done ur job."
- Added Rule: size the server from the measured CarmaCars load, larger than the CarmaCars server; check live stock before any quote; keep the monthly cost low; PiggyBank gets its own server on its own account. The pick reported was OVH Rise-LE-3 (32 GB, 8c/16t, CA$79.99 a month plus CA$79.99 setup), later reported ordered (REQ-019).
- Done when: almash.ca and hub.almash.ca serve from the Almash server through infra/ci/deploy-app.sh.

### REQ-005 Hub reads CarmaCars through its API only
- Status: in progress
- Proof: branch/PR: hub PR #20 (hub card built; read key is an owner step)
- Test: to be added with the work
- Asked: Nov 20 14:41
- Owner: "the Almash hub connects to CarmaCars through the API"
- Rule: A hub CarmaCars card using an owner-only, read-scoped API key (bookings, revenue, cash in, alerts, To-dos, fleet status); admin actions by deep link into carmacars.ca/admin; one-way, nothing from Almash sent into CarmaCars; key in the hub secrets.
- Done when: The hub card shows live CarmaCars numbers with the read key and sends nothing back.

### REQ-006 PiggyBank is separate from Almash
- Status: done
- Proof: site/db/migrations/0017_remove_piggybank.sql removes the business row and the careers outside feed; the only PiggyBank words left in site/ are the guards that refuse it (site/src/features/notes/config.ts bannedTerms, the tests). Checked Dec 19 (REQ-1273 sweep).
- Test: site/db/tests/06_jobs.sql (no PiggyBank in brands_public, no business row); site/scripts/smoke.ts (/careers and the feed never name PiggyBank)
- Asked: Nov 20 21:32
- Owner: "Do NOT mention PiggyBank on the Almash public site (almash.ca)"
- Rule: PiggyBank has its own server and probably its own GitHub org and Cloudflare account; the hub reaches it only by API key. Remove the business row (0007_site.sql), the careers feed (0013, PIGGYBANK_CAREERS_FEED_URL) and any page, sitemap, llms.txt or footer mention from the Almash site.
- Done when: No PiggyBank mention remains on almash.ca (grep of site/ is empty).

### REQ-007 PiggyBank card platform
- Status: not started
- Proof: branch/PR: hotfix-notes/piggybank-card-spec.md (spec only)
- Test: to be added with the work
- Asked: Nov 20 21:37 to 22:07
- Owner: "Wants rewards on every dollar spent (redeemable) and card tiers"
- Rule: Issuer adapter with a fake; tiers; points ledger from the issuer feed with refunds reversing points; minimum redemption 2,000 points = $10; no KYC; say "No FX fees"; no cash-out; no provisional credit in disputes; referral payout into the card within 2 weeks of funded spend; Telegram bot that controls everything; content calendar with staff approval; concierge 25% off; 4% funding fee only; US BIN, USD spend.
- Owner (Nov 20 about 21:45 to 22:20, chat turns 5741, 5747, 5757, added Nov 29 audit; date inferred): "Piggybank needs to be posting on x as well as other socials" / "Organic and paid and u make the accounts for all businesses" / "Blowfish is my supplier and they're not actually kyc required they just say that and they're also pufferfish btw." / "I'm pre sure blowfish has that already implemented lol"
- Added Rule: post on X, Telegram, Meta and TikTok, organic and paid, every post approved by staff. The issuer adapter is Blowfish (Pufferfish) with its own crypto deposit addresses as the default funding path. Copy never says KYC is required.
- Done when: The platform runs against the fake issuer with tiers, points, redemption and the bot.

### REQ-008 Social content calendar for every brand
- Status: in progress
- Proof: Dec 25 2026: CleanGuys release 4.3 is live since Dec 25 2026 03:26 UTC (run 51714775393, database 0135) with the kit calendar at /staff/social. Earlier: branch/PR: R48 port in each brand; Dec 20 built once in the kit (REQ-078): kit 0.43.0 `sql/social-plan.sql.tmpl` and `@almash/kit/social`, brands switch to it one by one (claude/social-kit-dec20)
- Test: packages/kit/src/sql/tests/27_social_plan.sql, packages/kit/src/social/model.test.ts; cleanguys db/tests/99_social_plan.sql
- Asked: Nov 20 11:35
- Owner: "an auto-generated CONTENT CALENDAR per business, approved by staff before anything goes live"
- Rule: Monthly calendar per brand: pillars, format mix, captions, hashtags, best times, audio suggestion; staff approval queue (approve, edit, reject, regenerate); nothing publishes unapproved; per-post performance feeds the next month. Claude creates the social accounts for ALL businesses where missing (owner sets passwords and codes).
- Asked (added, recorded Dec 4 from the chat audit): Nov 16, Nov 17 and Nov 19
- Owner (Dec 4 audit): "Are all of the businesses, including Karma Cars, generating social media content automatically?" / "Connect all brands to Instagram and TikTok and WhatsApp and Facebook directly" / "Every page is auto generating social content in video, photo, and carousel formats with captions and auto replies and music and everything right?"
- Added Rule (Dec 4 audit): Social content and direct social connections for every brand. Each brand connects to its Instagram, TikTok, WhatsApp and Facebook and auto-generates video, photo and carousel posts with captions, music and auto replies (follow the CarmaCars REQ-615 strategy rules).
- Done when: Each brand has a calendar and approval queue; accounts exist.
- Added Done when (Dec 4 audit): each brand has the four connections live and a scheduled job proving posts in three formats.

### REQ-009 Branded email on every device
- Status: in progress
- Proof: branch/PR: CarmaCars r48-mail 6eeb0924; per-brand SVGs in the port releases
- Test: to be added with the work
- Asked: Nov 20 11:39
- Owner: "emails must show cleanly with the logo on every device, for all businesses"
- Rule: Per sending domain: SPF, DKIM and DMARC audit then none to quarantine to reject; BIMI SVG from each brand's own logo (CMC where no trademark); Apple Branded Mail; every email written in that business's own branding.
- Done when: Each domain passes DMARC at quarantine or reject and shows its logo in Gmail and Apple Mail.

### REQ-010 Security audit of every build
- Status: in progress
- Proof: Dec 25 2026: AdRunners second audit answered in docs/security/audit-2026-12.md; CleanGuys second test passed on release 4.3. Earlier: Checked Dec 23 2026: every one of the eight repos has docs/security/audit-2026-11.md with every item answered. Open, owner: rotate the old Shopify Admin token (it sits in Zillions branch history), then its ignore line goes. Earlier: branch/PR: BuyBack done (13 findings fixed); others pending
- Test: each brand's security database and lint tests; cleanguys db/tests/28_security_audit.sql, 39_review.sql
- Asked: Nov 20 13:10
- Owner: "A Fable security audit of EVERY build" against the 20-item pen-test checklist
- Rule: Every build is audited against security-checklist-reel.md by a top-model helper before go-live (never Fable). The Zillions Shopify Admin token in branch history is rotated before go-live.
- Owner (Nov 20 about 21:30, chat turn 5730, added Nov 29 audit; date inferred): "Option 1" (a .gitleaksignore for the exact fake-key findings). Turn 5747 about 22:07: "Ignore that Shopify key for now and just keep building"
- Added Rule: the secret scanner ignores exact fingerprints only; real secrets are never ignored. The owner deferred the Zillions Shopify token rotation; the real token sits in the Zillions .gitleaksignore with a comment. Done when also needs: the token is rotated and its ignore line removed before Zillions goes live.
- Done when: Each brand has docs/security/audit-2026-11.md with every item answered.

### REQ-011 Almash Corp one number and one phone line
- Status: in progress
- Proof: Jan 2 2027, live 06:38 UTC (run 53260098715): hub 0061 sets up the shared number, so only the Quo key is missing, which the owner pastes on the hub's Phone page; the hub gives the number to a business that asks (`/internal/v1/comms/line`). Calls and texts of a known customer go to the right business, to several, or to none (tested). Every business but TokenRocket sends its texts through the hub. Read live Jan 2: of the five live sites only CleanGuys shows the number. Open, owner: the Quo key (OWNER_STEPS 4). almash.ca shows it and answers almash.ca/api/line, which Boook reads (live, run 53261470445). Ajar, Zillions, AdRunners and BuyBack show it from their next release (merged).
- Test: hub/db/tests/50_shared_line.sql, hub/db/tests/20_quo_full.sql, hub/src/lib/phone/live-call.test.ts; the number on each site GAP
- Asked: Nov 20
- Owner: Work contact is the Quo line for all Almash businesses except TokenRocket
- Rule: Every Almash business uses the shared Quo line and the cross-business lead inbox in the hub, except TokenRocket.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13 and Nov 15
- Owner (Dec 4 audit): "all of my other businesses share one phone number though." / "It's a smart idea to route customers by which database they exist in." / "I don't want a separate personal number for each rep. I never wanted that." / "Don't put this call may be recorded on those calls, because those calls will be through quo" / "[the Quo number] is the correct phone number for quo and for all Almash businesses (except TokenRocket)"
- Added Rule (Dec 4 audit): One shared phone number; no per-rep number; no recording notice. All Almash businesses except TokenRocket share the one Quo line; calls and texts are routed by which business's records hold the caller; no personal number per rep; no "call may be recorded" notice.
- Done when: Each brand's contact and lead flow goes through the shared line and hub inbox.
- Added Done when (Dec 4 audit): the shared number is set in each repo except TokenRocket; a known customer's call routes to the right business.

### REQ-012 Full keyword research for every Almash build
- Status: in progress
- Proof: Jan 2 2027: every keyword gap that needs no sign-in is built in all eight brands and marked with its file in each docs/seo/keywords.md, and the offer list is on every page family, kept by a test in each repo (PRs: ajar 254, boook.ca 239, zillions 235, cleanguys 204, adrunners 181, buybackprogram.ca 138, tokenrocket.ca 171, piggybank 142). Open: those releases going live; search volumes, which only Search Console gives (owner sign-in); BuyBack prices for the newest models (Admin). Earlier: Dec 25 2026 11:05 UTC: the keyword document is on main in all eight brands (BuyBack in PR 88). Open: offers on every page family where still missing, and Search Console figures (owner). Earlier: Dec 25 2026 10:10 UTC: PiggyBank document and gaps merged (PR 79, migration 0089, db/tests/89_missing_facts.sql), not live. Zillions live. Open: the BuyBack document (PR 86). Earlier: Dec 25 2026 07:00 UTC: Zillions gaps live since 05:24 UTC (PR 131), CleanGuys done but for Search Console, TokenRocket gaps on the server (run 51727727409), Ajar filters and offers live (PR 126). PiggyBank document is in its PR 79. Open: BuyBack and PiggyBank gaps, Search Console figures (owner). Earlier: Dec 25 2026: the document is on main in ajar, boook.ca, zillions, cleanguys, adrunners and tokenrocket.ca; buybackprogram.ca 86 and piggybank 78 wait for their next release. Gaps built: CleanGuys (live), AdRunners (PR 104: printing, delivery or both on every page family, grid now 820m addresses, not live), TokenRocket (PR 99, merged). Open: the gaps in the other five, and Search Console figures. Earlier: Dec 25 2026: docs/seo/keywords.md written for all eight brands: searches by intent, the page that should answer, who ranks now, and an offer check per page family. PRs: ajar 122, boook.ca 122, zillions 129, cleanguys 107, adrunners 102, buybackprogram.ca 86, tokenrocket.ca 98, piggybank 78. The gaps went to each brand's own work. Open: the gaps, a list bar with every offer on every page family, and Search Console figures (needs the owner's Connect; no volume is stated without it).
- Test: the offer list test in each repo: ajar tests/lint/offer-list.test.mjs, boook.ca src/lib/offer-bar.test.ts, zillions tests/unit/seo-offers.test.ts, cleanguys src/features/site-pages/list-bar.test.ts, adrunners tests/unit/search-offers.test.ts, buybackprogram.ca src/features/offers/families.test.ts, tokenrocket.ca src/site.test.ts, piggybank src/features/site/key-pages.test.ts
- Asked: Nov 27 04:01
- Owner: "same for every Almash build"
- Rule: Full keyword research with Search Console for every Almash site, after it for CarmaCars; SEO pages carry every offer of that business in list bars and on every page; area and product details only real cited data.
- Done when: Each Almash site has a keyword report and its offers on every SEO page.

### REQ-013 Hiring and onboarding in every brand
- Status: in progress
- Proof: live on the hub Dec 25 2026: one-click referral to Sales and onboarding reminders on days 1, 2 and 4 (PR 353, hub migration 0036, docs/changes/hub-0036.md, deploy run 51692339140). Not yet checked against the rule: WhatsApp group links, suspension emails, agreement before academy, terms pop-up, the clauses
- Test: hub/db/tests/36_hire_refer.sql, hub/db/tests/16_staff_onboarding.sql (the referral and the reminders); GAP for the parts not checked
- Asked: Nov 20 10:32 to 12:47
- Owner: "A referral becomes a one-click Yes, put me in Sales"
- Rule: Pre-filled referral, academy nudges on days 1, 2 and 4, WhatsApp group links locked with member tag step, suspension emails, agreement before academy, terms pop-up with one click accept, NDA and non-solicit clauses (non-compete for contractors only).
- Done when: Each brand with staff has the hiring flow ported.

### REQ-014 Evidence per fee and dispute kit in every brand with fees
- Status: done
- Proof: checked Dec 24 in all six brands that charge fees: the database refuses the fee until its evidence is attached (or an Admin gives a reason, which is logged), gathers photos and times by itself, and opens a To do naming what is missing. Ajar 0073_rental_charges, Zillions r48 port (zil.fee_evidence), CleanGuys 0050_r48_port, Boook 0041_stay_set, AdRunners 0035_r48b_every_brand, BuyBack 0054_r48_port. TokenRocket and PiggyBank charge no such fee
- Test: ajar 99_r48_charges.sql, zillions 26_r48_port.sql, cleanguys 27_r48_port.sql, boook 18_stay_set.sql, adrunners 24_r48b.sql, buyback 38_r48_port.sql (each repo's db/tests)
- Asked: Nov 20 10:47
- Owner: "EVERY fee instance needs evidence attached"
- Rule: Each brand that charges fees gathers evidence automatically, asks staff when it cannot, blocks the fee without it, and feeds a dispute kit (CleanGuys and Zillions: before and after photos, damage claims, no-show; BuyBack: device grading, IMEI and lock checks; Boook: check in and out photos and cleaner checklist).
- Done when: Fees cannot be charged without evidence in each brand.

### REQ-015 Almash usage and process rules
- Status: in progress
- Proof: branch/PR: CLAUDE.md
- Test: to be added with the work
- Asked: Nov 20 to Nov 27
- Owner: Opus for new features, money, security, privacy and tricky debugging; Sonnet for merges, test fixes, guides, small bugs; Haiku for trivial lookups; never Fable
- Rule: One combined CI run per release; helpers do not run CI; 4 or 5 helpers at once; queue new requests into the unreleased release; each business runs in its own project; GitHub is the source of truth for code and database; push finished work without asking; close unused browser tabs; use the web version of apps in the browser; ping the owner when work needs his laptop.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "Introduce all of these new updates to each of the business GitHubs and make sure that the business GitHub stuff that you've done is extremely thorough. Once you have done that, then I will authorize you to push them."
- Added Rule (Dec 4 audit): Push business repos only after the owner authorizes (Nov 13). OPEN QUESTION (Dec 4 audit): this conflicts with the standing rule in this file to push finished work without asking. Ask the owner whether the Nov 13 rule still holds for the Almash repos; until he answers, the newer rule stands.
- Done when: Each release follows the list.
- Amended Nov 29 (seventh pass), Nov 1 (CarmaCars chat turns 2860, 2862; date inferred): "Your usage is through the roof. Is there any way to be more efficient with it so that we can do more work every week and faster?" | "Ok just make sure to remember these efficiency things ur saying cuz we've discussed this before but u don't stick to it But I don't want functionality to get fucked up or builds to be broken or bad". Rules accepted: at most 3 helpers, one short report each, helpers never dispatch CI, one combined CI per release, a cheaper model for routine work, screenshots only when a look changed, owner requests queued into the next release, a fresh session per release, and no check weakened to save usage. Needs owner answer: at most 3 helpers, or 4 or 5 helpers at once (rule above)?
- Added Done when (Dec 4 audit): the owner has answered and this item is marked kept or dropped.

### REQ-016 Instagram reels applied
- Status: in progress
- Proof: Dec 25 2026: CleanGuys looked at by eye at 375, 820 and 1440 (PR 106). Earlier: Dec 23: rules for the 4 reels of Nov 20 are in docs/almash-port/design-rules-reels.md and each brand's CI enforces them (scripts/check-design.mjs or the kit's component rules). Later reels were handled as CarmaCars requirements and reach the brands through the port list. Left: a live visual check per brand once every brand is live.
- Test: brand CI design check
- Asked: Nov 20 to Nov 26
- Owner: "Open every Instagram reel the owner sent"
- Rule: Each reel is watched in the owner's browser (Instagram blocks the cloud), its rules written down and applied to CarmaCars and the Almash builds.
- Done when: Each reel has written rules and shipped changes.

### REQ-017 Plan AI agents for the VA jobs
- Status: done
- Proof: Dec 25 2026 10:10 UTC: the plan is the private document "Almash staff agents: jobs and monthly cost" (claude.ai, not in this repo). Earlier: branch/PR: low priority
- Test: GAP (a plan)
- Asked: Nov 26 07:06
- Owner: brainstorm only
- Rule: A private plan (not in any CarmaCars doc) for AI agents doing the VA jobs.
- Done when: The plan exists as a private doc.

### REQ-018 Separate accounts per business
- Status: in progress
- Proof: Jan 2 2027, live: the hub itself checks that the Quo account of its key holds our number, does not save a key of any other account, and never uses one (hub 0061, `hub.comms_quo_state.line_state`). Open: no key is set yet, so there is no yes or no until it is. Earlier: accounts-check run 51710959699, Dec 25 2026: neither Cloudflare key can open the CarmaCars domain. Dec 24 2026: a search of the main branch of all nine Almash repos finds no CarmaCars address or mailbox in site, workflow or server code, except the public car feed that Boook and Ajar show on purpose (REQ-104). Open: the values of stored secrets cannot be read, so which account each key belongs to is for the owner to confirm.
- Test: .github/workflows/accounts-check.yml (Cloudflare); hub/src/lib/phone/line-check.test.ts, hub/src/lib/phone/quo-key.test.ts, hub/db/tests/50_shared_line.sql (the phone line)
- Asked: Oct 21
- Owner: "i previously connected a different quo account for almash, this is a totally seperate quo account for carmacars. how do i keep the 2 things seperate? i also have a seperate cloudflare account and github for almash"
- Rule: Almash and CarmaCars keep separate Quo, Cloudflare and GitHub accounts; the Almash work phone line (+1 647-575-3377) is not the CarmaCars line. Almash edits resume once CarmaCars is live and optimized ("then we'll go back to editting almash").
- Done when: no Almash code or secret points at a CarmaCars account, and the reverse.

### REQ-019 One infrastructure for every business, same as CarmaCars
- Status: in progress
- Proof: Dec 24 2026: no vercel.json, wrangler file, @vercel package, Vercel variable or Supabase cloud address is left on main in any of the nine repos. Dec 25: the kit text check refuses Vercel, Workers, hosted Supabase and a server address in a public variable (PR 354, kit 0.55.0); a brand gets it when it takes that kit. Five sites answer from the server. Open, owner: the domains of AdRunners, TokenRocket and BuyBack, the PiggyBank server, and closing the old Vercel and Supabase cloud projects.
- Test: packages/kit/src/lint/hosting-check.test.ts
- Asked: Nov 28 19:33
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel"
- Owner (Nov 28 19:39, chat turn 6858): "The ovh server for Almash exists and so does the ses account and Cloudflare accout. Get everything live and get me to the final clicks for everything"
- Owner (Nov 29 13:41, answer to "keep or cancel Resend?", CarmaCars REQ-147): "b and Almash server alerts should go through the same structure as carmaCars, where it's there for marketing, and then we mostly use Amazon SES."
- Owner (Dec 4 16:27): "I keep getting emails from Vercel, but I've made it very clear that all of the Almash builds will not be using Vercel, and instead they'll be using the same infrastructure as Karma Cars does. So please make sure that is dealt with ASAP, because I want to deploy with Cloudflare and use my own server and whatever else that Karma Cars does."
- Dec 4 finding: no repo has vercel.json or a @vercel package on main. The emails come from 9 Vercel projects in the almashdev team (almash, buybackprogram, boook, adrunners, tokenrocket, cleanguys, zillions, almashauto, saudade) still linked to the GitHub repos; each push makes a failed Vercel build. The connector has no write access, so the owner disconnects the Vercel GitHub app (laptop step).
- Rule: every Almash business runs on this platform (the OVH server, Docker, Postgres, Caddy, Cloudflare DNS and proxy, Amazon SES, Quo for phone and texts), like CarmaCars. Email: every email, including server alerts, goes through Amazon SES; Resend is kept for marketing only (Nov 29 13:41, same structure as CarmaCars REQ-147). No Vercel project and no Supabase cloud project. Where an app needs sign-in, the REST layer or file storage, it uses the self-hosted pieces on the same server, as CarmaCars does.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 to Nov 14
- Owner (Dec 4 audit): "Don’t use vercel anymore. Switch to the same set up as carmacars." / "Idk vercel, we’re using the same infrastructure as carmacars remember" / "Ur gonna need to do that as well as do all the switches from vercel to cloudflare" / "I was sharing one backend for all of my websites previously ... I own all those businesses with no other business partners, so they can kind of have some commingling."
- Added Rule (Dec 4 audit): Infrastructure: OVH server, Cloudflare DNS, SES, Quo; no Vercel. All brands deploy to the Almash OVH server (one server, a database per business), with DNS on Cloudflare, email on Amazon SES and phones on Quo. No Vercel projects or deploys; every domain's DNS moves from Vercel to Cloudflare, done by Claude in the Almash Chrome.
- Done when: each business site answers from the OVH server through Cloudflare; no vercel.json, Vercel env vars or Supabase cloud URL remain in any repo; email goes through SES; the Vercel and Supabase cloud projects are listed for the owner to delete.
- Added Done when (Dec 4 audit): no repo has a Vercel deploy hook; every domain's records point at the OVH server in Cloudflare.

### REQ-020 Remove OpenClaw
- Status: done
- Proof: Dec 19 (REQ-1273 sweep): OPENCLAW_API_KEY dropped from docs/security-hotfix/README.md and docs/handoff/almash/EXISTING.md, the master-spec row removed; a search of all 9 Almash repos finds only this entry and its copies in each brand's docs/owner. No workflow or server reads it. Owner step: delete the OPENCLAW_API_KEY variable in the old Vercel project if it still exists (REQ-019 deletes that project).
- Test: grep -ril openclaw in every Almash repo (Dec 19): requirements entries only
- Asked: Nov 28 19:33
- Owner: "Openclaw is no longer being used. You can remove whatever was set up for that"
- Rule: no code, key, route, env var, doc or workflow for OpenClaw stays in any Almash repo or on the server.
- Done when: a search for openclaw in every Almash repo finds only this entry; the OPENCLAW_API_KEY secret is listed for removal wherever it is set.

### REQ-021 Apps for every business
- Status: in progress
- Proof: Jan 2 2027 10:20 UTC: every brand app is complete in code and has its store page; the last builds of TokenRocket and BuyBack for iPhone and Android passed in CI. Waits for: the Almash Apple and Google accounts, then one store build of each app. Earlier: Jan 2 2027: all 8 brand apps exist and run on the iPhone Simulator (REQ-094 and REQ-120 hold the detail). No store build: the Almash Apple and Google accounts do not exist. Left: the accounts (owner step), then a store build of each app.
- Test: GAP
- Asked: Nov 28 21:33
- Owner: "Don't forget that we want to launch apps for everything."
- Rule: every Almash business that has a portal (and CarmaCars, its REQ-084) ships an iOS and Android app in the stores, built from its website the way CarmaCars' native shell is, under that business's own store listing and branding.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "Also all are going to be apps"
- Added Rule (Dec 4 audit): Every build is also an app. Each business ships an app as well as a website.
- Done when: each business's app is live on the App Store and Google Play and opens its portal.
- Added Done when (Dec 4 audit): each repo has an app build.

### REQ-022 Every setup step is taken to the last click, with the exact place to click
- Status: in progress
- Proof: none yet. Recorded by the Nov 29 full chat audit; build state not verified
- Test: GAP
- Asked: Nov 29 03:57 to 04:11
- Owner: "ur instructions r unclear as to what to press and what to do for me" "tell me all the clicks u need me to do" "almash tokens: take me to the exact places to click for copy and pasting, make this easy for me"
- Rule: for every Almash setup that needs the owner (tokens, secrets, OVH reinstall, DNS, store accounts) the pages are opened in the Almash Chrome profile with fields filled, and the owner gets one list naming each exact click in order. He pastes and clicks only.
- Done when: each setup has a prepared page and a numbered click list, and the laptop list shows only the final clicks.

### REQ-023 Get the Almash server work done without being asked again
- Status: done
- Proof: Dec 23 2026: the server runs nine databases, Caddy and the live sites; `almash health` answers 85 ok, 0 faults (run 51459867889); docs/server/RUNBOOK.md and infra/businesses.conf say what is installed. AdRunners, TokenRocket and BuyBack wait only for their domains.
- Test: server-health workflow
- Asked: Nov 29 04:11
- Owner: "do the fucking server shit im fed up of bringing it up" "also idk whats currently on the almash ovh server, u set it up urself"
- Rule: the Almash OVH server work (REQ-004, REQ-019) is driven by Claude to the owner's final clicks without reminders, and a current note says what runs on the server.
- Done when: the server is provisioned, each brand is deployed on it, and a note lists what is installed.

### REQ-024 One central Almash careers page; Almash hires customer service and operations and sales
- Status: done
- Proof: live Dec 23: almash.ca/careers lists both open roles (Executive Assistant, Customer Service and Operations; Sales), read from the hub (careers_sync open_roles 2, no error). Every brand keeps its roles in the hub, which has been connected to all eight businesses since Dec 23 (almash PRs 329, 331; server job `hub-check` reads ok for every stream)
- Test: hub/db/tests/10_careers.sql, hub/src/lib/server/hub-link.pg.test.ts
- Asked: Nov 12 (chat turn 4804)
- Owner: "I want all Almash hiring pages to sync to a central Almash careers page and Almash should be hiring for customer service slash operations and for sales"
- Rule: every Almash business hiring page feeds one central Almash careers page; Almash recruits for customer service and operations, and for sales.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "I want all Almash hiring pages to sync to a central Almash careers page and Almash should be hiring for customer service slash operations and for sales" / "Do executive assistant / customer service / operations. $500 for Almash hiring as well sales"
- Added Rule (Dec 4 audit): Central careers page. Every brand's hiring page syncs to almash.ca/careers; Almash hires Executive Assistant / Customer Service / Operations at $500 a month, and Sales.
- Done when: the central page lists every open role from every business and the two role types are open.
- Added Done when (Dec 4 audit): a job posted on a brand shows on the central page.

### REQ-025 A business profile in ChatGPT for each Almash business
- Status: in progress
- Proof: Jan 2 2027: looked in the Almash Chrome: ChatGPT is not signed in there, so no business is claimed yet. The Business Hub page is left open at Claim. The weekly check is part of the Monday search check and writes the log in docs/owner/business-profiles.md. Earlier: Dec 25 2026: docs/owner/business-profiles.md holds the ready text for Ajar, Zillions, Boook and CleanGuys and what OpenAI accepts: online businesses can claim, local ones in Canada cannot yet. Open: the claims themselves in the Almash Chrome, one identity check by the owner, the weekly log.
- Test: GAP
- Asked: Nov 29 03:18
- Owner: "Apparently, we can submit our business to ChatGPT so that they have a business profile for us"
- Rule: each Almash business with a public website is claimed and verified in the ChatGPT Business Hub (same as CarmaCars REQ-182).
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "Make sure that ChatGPT business profile is checked on a regular basis for each business and set up for each business."
- Added Rule (Dec 4 audit): ChatGPT business profile per business, checked regularly. Each business has a ChatGPT business profile that is set up and checked on a regular basis.
- Done when: each business shows its verified profile with correct address, hours, phone, website and services.
- Added Done when (Dec 4 audit): each business has a profile and a weekly check log.

### REQ-026 The owner's name appears on no public page of any business
- Status: in progress
- Proof: Dec 25 2026: CleanGuys audit of 34 live pages found no owner name. Earlier: kit 0.2.1: packages/kit/src/seo/private-names.ts (the names as hashes), packages/kit/src/seo/audit.ts (the SEO audit fails a page or sitemap that names an owner). Each brand gets it when it re-vendors the kit; brands' customer emails still to check
- Test: packages/kit/src/seo/seo.test.ts 'private names'
- Asked: Nov 29 04:11
- Owner: "remove my name from everywhere asap" "It shouldn't be anywhere public at all. That's unacceptable."
- Rule: no Almash business site, public repository, structured data, sitemap or public PDF shows the owner's name (the same rule as CarmaCars REQ-181).
- Done when: a check fails the build when an owner name reaches a public page, and every Almash site and repository is clean.

### REQ-027 Setup, usage and account changes stay with the owner's own accounts and Chrome profile
- Status: in progress
- Proof: none yet. Recorded by the Nov 29 full chat audit; build state not verified
- Test: GAP
- Asked: Nov 28 19:46
- Owner: "You have access to 2 different Chrome profiles. One of the Chrome profiles is for Almatch and has everything signed out already."
- Rule: Almash browser work uses the Almash Chrome profile and the Almash accounts only; CarmaCars work uses the CarmaCars profile.
- Done when: no Almash step runs in the CarmaCars profile and no CarmaCars step in the Almash profile.

### REQ-028 BuyBack tests the phones it buys
- Status: in progress
- Proof: Checked Dec 23 2026: BuyBack has the QR self-test (src/features/device-test/SelfTest.tsx), the staff checklist with a grade and evidence per deduction, and a payout exists only after the seller signs the offer (db/tests/20_sales.sql:30, 76 to 82). Open: a real test phone goes through it once the site has its domain. Earlier: BuyBack (checked Dec 23 on main): QR self-test src/features/device-test/SelfTest.tsx, staff checklist StaffChecklist.tsx, A to D grade with evidence per deduction and seller e-sign before payout (migrations 0056 and 0058). Its CI check job passed on main Dec 21. The site itself is not live yet (domain not in Cloudflare).
- Test: db/tests/39_device_tests.sql, db/tests/20_sales.sql, tests/e2e/self-test.mjs in buybackprogram.ca
- Asked: Nov 20 (chat turns 5576 and 5578)
- Owner: "Buyback should have a way to test out phones that r being purchased." | "How about buttons? You missed that. I feel like there's still a lot of things there that you've missed. And like a manual checklist for scratches and dents and damages. Be more thorough."
- Rule: BuyBack has a seller QR self-test page, a guided staff checklist (every button, biometrics, zone-by-zone damage, ports, liquid, parts history, photo set with scale), identity and lock checks, A/B/C/D grading that sets the offer with evidence per deduction, and seller e-sign acceptance before payout.
- Done when: a test phone goes through the QR self-test and the staff checklist, gets a grade and an offer with evidence per deduction, and cannot be paid out before the seller e-signs.

### REQ-029 Smart data-check pop-ups (Almash half of CarmaCars REQ-278)
- Status: done
- Proof: Checked Dec 23 2026: each check has its pop-up and database test in all eight repos (kit data-checks); live on Ajar, Boook, CleanGuys and Zillions, the other four carry it to their first deploy (REQ-061). Earlier: Dec 20: kit 0.42.0 data-checks module (almash PR 298); brands Boook 98, CleanGuys 85, Ajar 91, AdRunners 82, Zillions 104, BuyBack 68, TokenRocket 82, PiggyBank 62; review fixes AdRunners 83, Zillions 105, BuyBack 69, TokenRocket 83, PiggyBank 63. Live on Boook, CleanGuys, Ajar, Zillions only after their next deploy.
- Test: db/tests data_checks file in each brand (Boook 55, CleanGuys, Ajar, AdRunners 72, Zillions 85, BuyBack 50, TokenRocket 49, PiggyBank 45); kit SQL test 26
- Asked: Nov 20 (chat turn 5573)
- Owner: "U should tell him the address is wrong as a pop up or something. Make this shit smarter"
- Rule: a registry of data checks (wrong-region address, licence missing or expiring, payroll, phone, name mismatch, agreement missing fields, WhatsApp tag) shows a blocking or warning pop-up with the fix inline; Admin sees open issues per person with a reminder button; each check has a test. Ported from CarmaCars by copying its code (REQ-001).
- Done when: each listed check shows its pop-up for a test person in each Almash business that has staff, Admin lists open issues with a reminder button, and every check has a test.

### REQ-030 One registry of every notification and data type (Almash half of CarmaCars REQ-279)
- Status: done
- Proof: Checked Dec 23 2026: docs/notifications/registry.md and the almash-check-notification-registry gate run on all eight main branches (piggybank scripts/check.sh:13). Earlier: docs/notifications/registry.md in each repo; Dec 20 kit 0.42.0 bin almash-check-notification-registry runs in CI on all 8 brands (PR 298 and brand PRs above)
- Test: almash-check-notification-registry (CI step in each brand)
- Asked: Nov 20 (chat turn 5628)
- Owner: "And you're mapping all notifications and emails and texts and pretty much all types of data that is necessary to build, right?"
- Rule: one registry lists each event with recipients, channels, template, locked or optional, and test, plus each record type with who can see or edit it; a check fails a build that adds an event or field without an entry. Ported from CarmaCars by copying its code.
- Done when: the registry exists in each Almash repo and a check fails a build that adds an event with no entry.
- Owner (Dec 5 09:30 Toronto, again): "Make sure all notifications and emails are mapped out for Almash businesses"
- Rule (Dec 5): each Almash repo carries docs/notifications/registry.md; the hub lists its own applicant and staff emails; gaps are marked Verified or Candidate and built in order.

### REQ-031 SEO, AEO and GEO check on every Almash site
- Status: in progress
- Proof: Dec 25 2026: CleanGuys live; its sitemap waits for Search Console (owner). Earlier: Audit written: docs/seo/audit-2026-12-23.md; its fixes ship in the Dec 23 brand releases. Open, owner sign-in: sending the sitemaps in Search Console and the ChatGPT profiles.
- Test: almash-seo-audit in every build
- Asked: Nov 28 19:53 (chat turn 6867)
- Owner: "Is our SEO AEO and GEO all perfect and tip top and ranking extremely well? Check it for carmacars and all the Almash builds"
- Rule: once a site is live on the Almash server, it gets the same audit as CarmaCars REQ-168: technical SEO (titles, canonical, structured data, sitemap, robots, speed), answer-engine readiness (FAQ and direct-answer blocks, llms.txt), and local search (business schema, name, address and phone consistency, Google Business and ChatGPT profiles), using Search Console data from the site's own property. Safe fixes ship; any decision that drops traffic goes to the owner.
- Done when: each Almash site has a written audit, its fixes shipped, its sitemap submitted to Search Console, and its ChatGPT profile (REQ-025) claimed.

### REQ-032 The simple sites also get an admin portal, a database and email
- Status: in progress
- Proof: Checked Dec 23 2026: TokenRocket, Boook, BuyBack and AdRunners each have an admin portal, their own database and SES mail in their own brand. Boook is live; the other three wait for their domains (owner step). Earlier: Checked Dec 20 and 23: TokenRocket, Boook, BuyBack and AdRunners each have staff and Admin portals, their own database and branded SES mail in code; Boook is live. Left: AdRunners, TokenRocket and BuyBack domains in Cloudflare, then a real SES send on each (owner).
- Test: each brand's own suite
- Asked: Nov 28 16:15 (chat turn 6827)
- Owner: "Wdym by simple sites with no admin database or email. Those sites should definitely have all of that."
- Rule: tokenrocket.ca, boook.ca, buybackprogram.ca and adrunners are not brochure sites: each gets an admin portal, its own database and branded email (SES), built by copying the CarmaCars parts and changing names, branding and words.
- Done when: each of the four sites has a working admin portal, a database, and branded transactional email sent through SES.

### REQ-033 The Nov 28 port leaves nothing hanging
- Status: joined
- Joined: REQ-150 (Jan 2 2027): docs/almash-port/carry-over.json is the one list of every CarmaCars change for each business
- Proof: branch port-carmacars-nov28 merged to main in the 9 Almash repos (checklists only, no code ported yet)
- Test: GAP
- Asked: Nov 28 14:01 (chat turn 6799); copy rule Nov 28 18:52 (turn 6841, in REQ-001)
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Rule: every applicable change of the CarmaCars Nov 28 hotfixes is built into each Almash repo by copying the CarmaCars code; no port branch stays open and no checklist item stays unbuilt.
- Done when: each repo's port-carmacars-nov28 checklist has every item built and a ledger line, and no open port branch remains.

### REQ-034 tokenrocket.ca is back on Cloudflare with its nameservers changed
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 27 (chat turn 6417)
- Owner: "do the Roshan and Token Rocket and Academy video shit for me once you have access to my laptop."
- Rule: tokenrocket.ca was removed from Cloudflare because its nameservers were never changed at the registrar. It is added again to the Almash Cloudflare account and the registrar nameservers are changed, in the owner's Almash Chrome profile.
- Done when: tokenrocket.ca is active on the Almash Cloudflare account and a DNS lookup shows the Cloudflare nameservers.

### REQ-035 Review every notification and add the missing ones (Almash half of CarmaCars REQ-279)
- Status: done
- Proof: Checked Dec 23 2026: every catalogued event has a recipient and a channel; the last gap, a chat answer to a visitor who left the page, goes by email (kit 0.49.1, brand PRs ajar 109, zillions 117, cleanguys 95, boook.ca 107, adrunners 92, tokenrocket.ca 90, buybackprogram.ca 79, piggybank 71, live on the four live brands Dec 23). Earlier: Dec 20 notification matrix DB test per brand and missing emails added (data-check reminders per brand, BuyBack staff_outside_review, TokenRocket 6 registry rows, Boook payment_reminder); PRs as REQ-029. Ajar chat message email still open (kit chat design).
- Test: db/tests notification_matrix file in each brand (Boook 56, AdRunners 73, Zillions 86, BuyBack 51, TokenRocket 50, PiggyBank 46)
- Asked: Nov 27 (chat turn 6450)
- Owner: "I think you need a thorough review of every single notification sent out as many are missing"
- Rule: each Almash build gets the same audit as CarmaCars: a matrix of every event by recipient and channel (bell, push, email, text, calendar invite) as present, added or fixed, with each missing notification added in the brand's voice.
- Done when: each Almash repo has its notification matrix, each missing notification is added, and a DB test fails when a catalogued event has no recipient or channel.
- Owner (Dec 5 09:30 Toronto, again): "Make sure all notifications and emails are mapped out for Almash businesses"
- Rule (Dec 5): each Almash repo carries docs/notifications/registry.md; the hub lists its own applicant and staff emails; gaps are marked Verified or Candidate and built in order.

### REQ-036 Tests run on the Almash server or from 2am to 7am, not on GitHub minutes
- Status: in progress
- Proof: Dec 25 2026: every workflow of this repo reads the variable RUNNER, so tests can move to our own machine with one setting. All nine repos are public and use standard runners, which GitHub does not bill, so no minutes run out today (REQ-077). A public repo's pull request can carry any code, so the live server, which holds customer data, does not run them. Decision: move the tests when the repos go private, on a machine that is not the live server.
- Test: GAP
- Asked: Nov 27 (chat turns 6481, 6484, 6486, 6488)
- Owner: "or just do the tests only at night from like 2am to 7am no? also laptop is on" / "keep the repo public until u switch to the server, i dont wait to get stuck not having github minutes cuz u cant figure out how to switch to the server"
- Rule: CI and test jobs run on the Almash server, or only in a test window of 2am to 7am Toronto, so GitHub minutes never reach zero. The repositories stay public until the server runner is proven. Same rule as CarmaCars REQ-088.
- Done when: CI and test jobs run on the Almash server or only in the 2am to 7am window, the runner is proven on a full run, and GitHub minutes stay above zero.

### REQ-037 Get the Made-in-China account back; answer Alibaba and Made-in-China messages
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 24 (chat turns 5920, 6016)
- Owner: "U need to get me back on made in China asap" / "made in China, alibaba responded to"
- Rule: the appeal to the Made-in-China support address is sent from the owner's Gmail and the account works again. Alibaba and Made-in-China messages are answered, with drafts shown to the owner first. The CarmaCars REQ on answering supplier RFQs covers RFQs only; this adds the account appeal. The CarmaCars Quote Desk refresh (CarmaCars REQ-302) waits on it.
- Owner (Nov 21, chat turn 5805, added Nov 29 audit; date inferred): "That made in China tab is extremely important because that's where the tracker supplier was. U need to make sure I get back in there"
- Added Rule: recover and record the tracker supplier's company and contact whatever the appeal outcome (CarmaCars REQ-334). The Quote Desk refresh is CarmaCars REQ-302 (Rental Desk: REQ-284).
- Done when: the appeal is sent, the account works again, and every open Alibaba and Made-in-China message has an answered draft.

### REQ-038 The Almash hub does admin work for every business from one place
- Status: in progress
- Proof: Jan 2 2027: scripts/hub-coverage.mjs makes docs/hub-coverage.md from every business's own code (520 pages: 74 full, 258 read, 188 that belong in the business, no gaps), each with its reason; CI refuses a row without one. The 27 gaps are closed by one migration each: site 0040 and hub_reads in the seven business repositories (all merged), and a review of Zillions or TokenRocket is published or hidden from the Inbox. Every read the businesses let the hub call was run against databases built from those branches. Business admin opens a record from its list (hub/src/lib/ui/records.ts). The shared phone line shows on almash.ca, Ajar and Zillions' own shop, and almash.ca answers /api/line, which Boook reads. The hub and almash.ca are live with it (Jan 2, runs 53260098715, 53261470445). Live Jan 2: Ajar, Boook, CleanGuys and Zillions, and TokenRocket on its server; the hub reads all eight businesses. Left: the next releases of BuyBack and AdRunners (not open yet), and one look by the owner once signed in. Earlier: Checked Dec 23 2026: docs/hub-coverage.md lists every admin page of every business (325) as full, read or one-click, each with its reason; the hub has Inbox, Earnings, Leads, Visitors, Customers, Phone, Hiring, Growth and Audit across businesses, live on hub.almash.ca. Open: the signing keys between the hub and each business (server job hub-link), then a read of live data from each. Earlier: Hub has one approval queue, earnings, leads, visitors, customer search, alerts, To dos, one sign-in and one digest. docs/hub-coverage.md lists every admin and staff page of the 8 businesses with a reason (Dec 23). Left: live check in the hub against each live business, and reads for the newer pages that open in the business.
- Test: hub/db/tests, hub/src/lib/server/hub-link.pg.test.ts, hub/src/lib/ui/records.test.ts, scripts/hub-coverage.mjs --doc in ci.yml
- Asked: Nov 24 (chat turns 5965, 5968)
- Owner: "Make sure Almash portal can do admin work merged across every single business and it's not annoying. Like for example but not limited to, approving all socials, viewing earnings etc" / "EVERYTHUNG even leads and visitors and everything else. Don't skip shit"
- Rule: the hub shows one approval queue (socials, refunds, payouts, quotes, applications, reviews), earnings per business and combined, leads, live visitors, customer search, alerts and To dos from every business in one list, with one sign-in and one digest. This covers every business except PiggyBank and CarmaCars per the hub spec. A coverage matrix lists every admin function as full, read or deep-link, with a reason for each. REQ-005 covers only the CarmaCars read card.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12
- Owner (Dec 4 audit): "there was a shared admin portal and staff portal for Almash to use across all of my businesses. And it actually worked. So each of the businesses will have its own admin and staff access, but Almash will have one for all of them combined all together."
- Added Rule (Dec 4 audit): Shared Almash admin and staff portal. Each business has its own Admin and staff access; Almash has one combined portal over all of them. PiggyBank stays separate; Zillions, CleanGuys, AdRunners, TokenRocket, Ajar and Boook sit together under Almash.
- Done when: each function above works in the hub and the coverage matrix has no unexplained gap.
- Added Done when (Dec 4 audit): an Almash admin sees every grouped business from one portal; PiggyBank is separate.

### REQ-039 All Almash builds live and working, with their services
- Status: in progress
- Proof: Jan 2 2027 04:00 UTC, server health: 111 checks good, no fault; almash.ca, the hub, Ajar, Boook, Zillions and CleanGuys are live and healthy; every business answers the hub both ways. Email by SES works. Waits for the owner: the Quo key and its credits, the card provider's approval, the domains of TokenRocket, BuyBack and AdRunners, the Apple and Google accounts, the OnlineJobs, Made-in-China and Alibaba sign-ins.
- Test: .github/workflows/server-health.yml, server-job.yml with hub-check
- Asked: Nov 24 (chat turn 6016)
- Owner: "Work as fast as possible. Need new payment provider, email provider, twilio working, quo working, ses working, server working, all ASAP with stripe shit filled out and App Store applied and all online jobs, made in China, alibaba responded to and all Almash builds live and functional"
- Rule: the new payment provider, SES, Twilio and Quo work; the Almash server serves every business; Apple and Google accounts are applied for; OnlineJobs, Made-in-China and Alibaba messages are answered; each Almash build is live and healthy. REQ-003 and REQ-004 cover the apps and the server in principle; this is the dated all-at-once instruction. The card processor is still to be chosen (CarmaCars REQ-292): on Nov 29 13:41 the owner rejected Helcim only and Stripe is closed (REQ-300).
- Done when: each service and each build above works, checked by a live health check per build.

### REQ-040 App Store seller: the numbered company for CarmaCars, Almash Corp for Almash builds
- Status: in progress
- Proof: Jan 2 2027 10:20 UTC: the store pages and the privacy answers of all 8 apps are ready and name no seller yet. Waits for: the owner choosing the company that holds the accounts. Earlier: Jan 2 2027: CarmaCars is set up with its numbered company as the seller. The Almash seller waits for the company that will hold the accounts (owner step). Left: the accounts, then the seller named in each listing, privacy policy and terms.
- Test: GAP
- Asked: Nov 1 (CarmaCars chat turns 2844, 2846; date inferred)
- Owner: "Also the App Store cannot publically display our corp number. That's insane. We need a workaround for that" | "Cannot rename corp. either have to launch it from Almash Corp or from a separate corp or just do the numbered corp"
- Rule: the CarmaCars app's App Store seller is the numbered company; every Almash build publishes under Almash Corp. Store listings, privacy policy and terms name the publisher and the operating company. A publishing agreement between Almash Corp and the numbered company is no longer needed for the Almash builds; flag for the lawyer only if the CarmaCars listing needs one. Related: REQ-003 and CarmaCars REQ-291.
- Owner (Nov 29 13:41, answer to "which seller shows on the App Store?"): "for carmacars, it's the numbered corp, for Almash builds it's Almash"
- Done when: each store listing shows its seller (the numbered company for CarmaCars, Almash Corp for Almash builds); the privacy policy and terms name it.

### REQ-041 Platform plan: apply the CarmaCars build to every business, three new sites, shared login, supplier logins, white-label
- Status: in progress
- Proof: One line per site in docs/owner/master-spec.md, Platform status (Dec 23). Left: a standalone boat rental site, one shared customer login, and paid white-label tiers (they wait on the owner's insurance, payment and partner agreement choices).
- Test: GAP
- Asked: Nov 5 (CarmaCars chat turns 2929 to 2944; date inferred)
- Owner: "Once this is all done, we're going to apply everything you've built here for my other businesses' websites and also start up 3 new websites, boat rental, property rental, and p2p everything rental (ajar.rent). I'm just telling u this to prepare u for it" (turn 2929, exact). The later asks come from the audit file, not re-pulled word for word: rebuild zillions.ink and cleanguys.ca; update the Almash site to connect every backend for shared staff, admin and customers; supplier logins and white-labelling for Zillions and CleanGuys; white-label for CarmaCars sales staff and self-managed owners (a free tier with a paid upgrade, like brand.zillions); each build separate with its own database but sharing the Cloudflare and database-server accounts; Piggybank.cards separate and lowest priority; reuse the GitHub code of the other sites.
- Rule: one line per site (boat rental, property rental on boook.ca, p2p on ajar.rent, zillions.ink, cleanguys.ca) with its status. One shared staff, admin and customer login across builds, each build with its own database. Supplier logins for Zillions and CleanGuys. White-label free and paid tiers for sales staff and owners, which first needs insurance, company and payment, partner agreement and brand rules settled. Piggybank stays lowest priority. Related: REQ-001, REQ-032, REQ-038.
- Done when: the one-line-per-site status exists; one shared login works across builds; supplier logins are live for Zillions and CleanGuys; a white-label free tier and a paid tier exist; each build has its own database.

### REQ-042 Documents shared with the CarmaCars partner never name the owner's other businesses
- Status: done
- Proof: Dec 20 carmacars scripts/check-partner-docs.mjs inside scripts/check-text.sh (carmacars, in the release branches train4z88 to 4z90, checked Dec 25); partner handoff no longer points to the owner requirements file
- Test: carmacars web/src/lib/vendor-names.test.ts (partner docs cases)
- Asked: Nov 5 (CarmaCars chat turns 2948, 2950; date inferred)
- Owner: "Don't update that knowledge base doc for [the partner] and tell him about my other businesses, that's weird" (from the audit file, turn 2950; not re-pulled word for word)
- Rule: no document shared with the CarmaCars partner (handoff doc, knowledge base, townhall deck, CarmaCars repo docs) names the owner's other businesses. REQ-026 hides the owner's name on public pages only.
- Done when: a check scans those documents for the Almash brand names and fails on any hit.

## 2. Added Dec 4, 2026 (handoff to the Claude Code project)

### REQ-043 SEO pages for every business, with the CarmaCars spec as the template
- Status: in progress
- Proof: Jan 2 2027: each docs/handoff/SEO_PAGES.md is rewritten from the code: page families, multipliers, sections against the CarmaCars template and counts (PRs: ajar 254, boook.ca 239, zillions 235, cleanguys 204, adrunners 181, buybackprogram.ca 138, tokenrocket.ca 171, piggybank 142). Open: sitemaps in Search Console (owner sign-in), and the public addresses of AdRunners, BuyBack and TokenRocket (owner). Earlier: Dec 25 2026: CleanGuys live with nine services on every page family. Earlier: Checked Dec 24 2026: the grids, page boards, counts and cap are built and tested in every brand (REQ-071, REQ-080, REQ-081, REQ-082, REQ-084), and docs/notifications/registry.md is in each repo (REQ-030). Open: AdRunners, BuyBack, TokenRocket and PiggyBank are not live (REQ-061) and the sitemaps wait for Search Console (owner).
- Test: each brand's grid test (REQ-071)
- Asked: Nov 30 (after the usage reset); earlier: a massive number of programmatic pages ("billions") for every Almash site
- Owner: (recorded wording, Nov 30) give every Almash business its own SEO page multipliers and per-page information, as thorough as the CarmaCars spec, using it as the base template; figure out the relevant multipliers and info for each business
- Rule: each business gets programmatic SEO pages with its own multipliers and per-page data sections as deep as the CarmaCars vehicle page spec: every service and synonym, every place in the enabled regions, real cited data only, charts and icons, a human-written paragraph per section, every offering on every page, the brand's design kit. No bloat pages outside the market. The exact page count is reported before submission. SEO, AEO and GEO on every page.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13, Nov 15 and Nov 30
- Owner (Dec 4 audit): "Make sure the SEO is really good across all of the Almash websites, even the almash one itself." / "Make a fuck ton of seo pages for each Almash page, like billions" / "make sure every single seo page and every notification is setup for all of the other pages" / "make sure every single Almash build has a relevant multiplier for the SEO pages for all sorts of different features and information built in for each build. ... Use what I gave you as a base template and add in as many multipliers just the same way that I did but for each other business."
- Added Rule (Dec 4 audit): SEO: very thorough pages and multipliers per business. Each business gets the CarmaCars SEO system (multipliers, page sections as thorough as the CarmaCars vehicle page spec, sitemaps, Search Console) and the full notification set.
- Done when: each brand's SEO_PAGES.md maps its multipliers and sections to the CarmaCars template, the pages are live, sitemaps are submitted and the counts were reported.
- Added Done when (Dec 4 audit): each repo lists its multipliers and page sections, pages exist, and a notification registry exists.

### REQ-044 Every business launches its app on the App Store and Google Play, ranking high
- Status: in progress
- Proof: Jan 2 2027 10:20 UTC: the full listing of all 8 apps is on main, in apps/<brand>-native/store: name, subtitle, keywords, description, review notes, privacy answers, and captioned pictures in six sizes (iPhone, iPad, iPhone Duo closed and open, Android phone and tablet), checked by packages/kit/bin/native-store-check.mjs. Waits for: the accounts, a store build, a demo account per app for the reviewer, and the submission. Earlier: Jan 2 2027: no app is submitted. It waits for the Almash Apple and Google accounts (owner step; REQ-003, REQ-021, REQ-040). Left: accounts, a store build, the full listing, and the submission of each app.
- Test: GAP
- Asked: Dec 4
- Owner: "make sure we rank high on the app store when we launch." / "Yeah, you're supposed to launch that ... And you're supposed to be launching it for each Almash business."
- Rule: each Almash business's app is actually submitted and launched (not only built), under Almash Corp as seller (PiggyBank under its own accounts), with a full store listing (keywords, screenshots, review plan) built to rank high at launch.
- Done when: each business's app is live on both stores with a full listing.

### REQ-045 Every Almash build live with the full setup checklist
- Status: not started
- Proof: queue doc section 8; each brand's docs/handoff/GO_LIVE.md
- Test: GAP
- Asked: Nov 30, Dec 1
- Owner: (recorded wording, Nov 30) Almash builds must include setup of: Google Search Console, Quo, Amazon SES, Cloudflare, the server, Google Workspace emails and aliases, Supabase if needed, Gemini if needed, our own AI on the server, subdomains, the payment processor
- Rule: for every Almash business: domain on Cloudflare (WAF, caching, crawler settings); the Almash server with CI, deploy and backups; subdomains; own database from migrations in GitHub; the server's own AI for chat and auto-replies (Gemini only for images); Workspace mailbox and aliases; SES with DKIM, SPF and DMARC; Quo (shared line, except TokenRocket); the payment provider; Search Console and Bing; analytics with bot filtering and the visitor map; SEO pages from the template; owner's name nowhere public. Domains the owner still has to register or point (adrunners.ca, boook.ca, buybackprogram.ca, the tokenrocket.ca nameservers) are the only dependency; everything else is done up to his last click.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "There's a lot you have to do for the Almash builds once they go live ... like Google Search Console setup and doing the QUO setup and the Amazon SES. And Cloudflare and the server. And the Google Workspace emails. And the aliases. And if Supabase is needed, then that too. And Gemini, if that's necessary. And putting an AI into the server for Almash. And the subdomain stuff. And the payment processor."
- Added Rule (Dec 4 audit): Setup checklist when each build goes live. Each build has a go-live checklist covering every item named, done by Claude up to the owner's final clicks.
- Asked (added, recorded Dec 4 from the chat audit): Dec 1
- Owner (Dec 4 audit): "bring every single Almash build live. and every component of them too. All integrations, all connections, and full tests."
- Added Rule (Dec 4 audit): Bring every Almash build live, fully tested. After the CarmaCars work (owner, Nov 29: "do carmacars for now and then we'll do almash builds later once theyre live"), every build goes live with all integrations and full tests.
- Done when: each business passes a live health check with every checklist item ticked.
- Added Done when (Dec 4 audit): each repo's checklist is complete with proof per item.
- Added Done when (Dec 4 audit): each site is live and its full test suite passes.

### REQ-046 Shared CarmaCars staff tools in every Almash build
- Status: in progress
- Proof: Jan 2 2027: in the hub a test person in each of the six roles used the inbox, People waiting, Unanswered, Leads, the call helper with its scripts, the staff meeting and interviews in a browser (hub/scripts/e2e/staff-tools.mjs, 163 checks). The hub's leads are hottest first within each brand's own scale (hub/src/lib/ui/needs.ts byHeat, hub 0065, not live yet). Open in the hub: it has no prize game. Earlier: Dec 25 2026: CleanGuys live: tips, e-sign and the agents page. Earlier: Checked Dec 24 2026: one inbox, unanswered list, leads and meetings for every business live in the hub (hub/src/app/(portal)/(skeleton)/inbox, unanswered, leads, meeting). The kit e-sign tool is in Ajar, Zillions, CleanGuys, AdRunners and TokenRocket; Boook, BuyBack and PiggyBank have signing code of their own. Tips: Boook 0041, BuyBack 0054; none in PiggyBank, which has no crew. Call scripts: Boook 0004, BuyBack 0005; none in PiggyBank, which has no phone line. Read from the code. Open: each tool used by a test person in every role.
- Test: cleanguys db/tests/25_tips.sql, 32_parity_desks.sql; hub/scripts/e2e/staff-tools.mjs (the hub's tools, a test person in every role), hub/scripts/e2e/access.mjs; the sites' own tools by a test person in every role GAP
- Asked: Nov 15, Nov 24, Nov 30, Dec 1
- Owner: "Same inbox in every Almash build." (Dec 1) / leads hottest first "Same for every Almash build." (Nov 30) / PDF filler and signing "Same tool in every Almash build." (Nov 30) / tips "on CarmaCars and across all Almash builds" (Nov 15) / townhall and interviews in the site, "the same setup should serve Almash staff" (Nov 24)
- Rule: copied from CarmaCars into every build and the hub: central inbox for every channel, leads sorted by a heat score, the PDF filler and e-sign tool, tips, the call helper pop-up with scripts and signals, prize games, townhall and interviews inside the site.
- Done when: each tool works in each build for a test person in every role it applies to.

### REQ-047 Growth for every business: Growth operator, backlinks, holiday promos
- Status: in progress
- Proof: Live on hub.almash.ca since Dec 23 2026 (deploy run 51443095046). Open: staff using it, and PiggyBank, which is not on the hub. Earlier: hub/db/migrations/0030_growth.sql; hub/src/app/(portal)/(skeleton)/growth/page.tsx; docs/changes/hub-0030.md (built once in the hub for every business it serves; PiggyBank is not on the hub and has none yet)
- Test: hub/db/tests/28_growth.sql
- Asked: Nov 30
- Owner: "This will have to get done across all businesses." (backlinks) / Growth operator: "Roll it out to every Almash business."
- Rule: every business gets the Growth operator portal, a repeatable backlink and listings tracker, and promos scheduled ahead of every holiday and event. ChatGPT profiles are REQ-025; the content calendar is REQ-008.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "a good strategy to build a presence across many different websites, which increases our reputation. This will have to get done across all businesses."
- Added Rule (Dec 4 audit): Backlinks and web presence for every business. The CarmaCars backlink and presence system runs for every business.
- Done when: each business has the role, the tracker and a promo calendar in use.
- Added Done when (Dec 4 audit): each business has a backlink log.

### REQ-048 Investor portal per business
- Status: in progress
- Proof: Dec 23 2026: the investor portal with its database tests is in all eight repos. Open: an Admin uploads each business's documents.
- Test: each brand's investor portal database test
- Asked: Nov 24
- Owner: (recorded wording) every business's investor portal must hold that business's business plan, financial forecast, investor pitch deck, feature decks and a what's new / updates feed
- Rule: each business has an investor portal with those documents and an updates feed.
- Done when: each portal shows every document and the feed.

### REQ-049 Self-healing sites
- Status: done
- Proof: Checked Dec 23 2026: tick jobs now report their error in masked words (kit platform/error-text), so message playbooks match; each brand applies the queue.outbox fix to a test failure (brand PRs ajar 109, zillions 117, cleanguys 95, boook.ca 107, adrunners 92, tokenrocket.ca 90, buybackprogram.ca 79, piggybank 71, live on the four live brands Dec 23). Earlier: Dec 20 each brand applies the queue.outbox playbook to a test SES 503 failure by itself (Ajar 90, AdRunners 80, Boook 97, BuyBack 66, CleanGuys 84, PiggyBank 60, TokenRocket 80, Zillions 102). Gap: tick errors reach heal by type only (kit platform/tick.ts), so message playbooks for tick errors cannot match yet.
- Test: db/tests/99_self_heal_known_fix.sql in each brand
- Asked: Nov 25
- Owner: (recorded wording) wants his sites to self-heal on their own (a built-in database of fixes the site matches and applies automatically), not Claude fixing problems on a schedule
- Rule: the CarmaCars self-heal (REQ-196 there) is ported to every build and the hub.
- Done when: each build applies a known fix to a matching test error by itself.

### REQ-050 AI agents for remote staff roles, supervised (after all build work)
- Status: in progress
- Owner, Dec 24 2026 20:15 UTC: "Make sure you build the agents for every single type of staff, for every single build, and then also make sure that the apps and websites are all built for every single business."
- Design, Dec 24: one shared agent module in the kit, one migration per brand, one runner on the Almash server. An agent works through its brand's own portal rules and stays off until the owner sets the budget.
- Proof: Dec 25 2026 11:05 UTC: BuyBack and PiggyBank agents are merged and off (until switched on; PiggyBank waits for its server). Earlier: Dec 25 2026 10:10 UTC: 20 brand agents are on (Boook 6, Ajar 5, Zillions 5, CleanGuys 4). PiggyBank agents merged (PR 77), waiting for its server; BuyBack, AdRunners and TokenRocket wait for their domains. Nine real items all ended with a person; no agent has answered a real customer yet. Earlier: Dec 25 2026 07:00 UTC: the stricter rules PR is merged in boook.ca 120, zillions 132, adrunners 101, buybackprogram.ca 85 and 87, tokenrocket.ca 94; open in ajar 120, cleanguys 105, piggybank 77 and 80. Kit 0.65.0 (almash PR 404) and one runner for every site with one shared monthly limit (almash PR 405). Earlier: Dec 25 2026: AdRunners and CleanGuys have an agent per staff role merged, off until the key and the budget are set (owner). Earlier: Dec 25 2026: kit 0.56.0 (almash PR 338, merged) with one agent for every staff role; merged in ajar 114, boook.ca 112, zillions 123, cleanguys 102, adrunners 100, buybackprogram.ca 84, piggybank 75. Open: tokenrocket.ca 94, the stricter rules PR of each brand, the live deploys, and the AI key with its budget (owner). Agents stay off until then. Earlier: queue doc sections 11, 14, 15; REQ-017 is the private plan
- Test: infra/tests/site-agents.test.sh, agents/sites.test.mjs, each brand role agent database test
- Asked: Nov 30
- Owner: "all of the staff types for VAs, such as customer service, fleet, finance, growth, and maybe even sales, can be created into agents. And admin can monitor these agents, or we can hire one full-time VA to monitor these agents. Either across all businesses or just for CarmaCars."
- Rule: role agents (customer service, operations, finance, growth, maybe remote sales) take escalations for every business, shared across brands or under an Almash master agent (owner to decide); field and in-person staff stay human; money stays a To do for a person. Final priority.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "they should exist for every business. But for the Almash businesses, they can probably be shared, or they could be supervised by a Almash master agent maybe, or something."
- Added Rule (Dec 4 audit): AI agents per VA role, supervised. After the builds, VA-role agents exist for the Almash businesses, shared or under an Almash master agent, supervised by an Admin or a full-time VA.
- Done when: the owner has chosen the setup and the agents run with a monitor view. Also: every staff role in all eight brands has a tested agent.
- Added Done when (Dec 4 audit): the setup is chosen with the owner and a test escalation is handled.

### REQ-051 One Claude Code project for all businesses; master spec and requirements in every repo
- Status: done
- Proof: Checked Dec 23 2026: docs/owner/master-spec.md and requirements.md are on the main branch of all eight, brought up to date Dec 23. Earlier: docs/owner/master-spec.md in this repo and every brand repo (branch docs-master-spec, Dec 4)
- Test: GAP (documents)
- Asked: Dec 2
- Owner: "A master spec for each business: what it is, offerings, pricing and fees, roles and portals, workflows, integrations and accounts, the rules the owner has given (with his words and dates), what's done, what's open, and known bugs." / "Every instruction from this chat written into each repo's docs/owner/requirements.md ... committed and pushed." / "Nothing lives only in chat."
- Rule: one Claude Code project holds every business, each with its own repo. Each repo has docs/owner/master-spec.md and docs/owner/requirements.md, kept current; every new instruction is written there in the same turn.
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "I need an extremely, like, super thorough document, like a master spec doc about each business to be sent to it for reference as to memory."
- Added Rule (Dec 4 audit): A master spec per business. Each business has an extremely thorough master spec document, kept as its reference memory.
- Done when: every repo's docs-master-spec branch is merged to its default branch and both files are current.
- Added Done when (Dec 4 audit): each business has a master spec in the shared Claude Code project.

### REQ-052 Local accounting in each business; no outside accounting software
- Status: done
- Proof: Checked Dec 23 2026: accounting page and ledger database test in all eight; no outside accounting product in code; Ajar, Boook, CleanGuys and Zillions are live with it. Earlier: ledger package ported in the R48 brand ports (see REQ-001)
- Test: GAP
- Asked: Nov 15
- Owner: (recorded wording) No Xero (or other outside accounting software): accounting is done locally inside each business's own site
- Rule: each business keeps its books in its own site (ledger, expenses, statements); no outside accounting service.
- Asked (added, recorded Dec 4 from the chat audit): Nov 16
- Owner (Dec 4 audit): "Fuck xero, do the accounting locally on the sites."
- Added Rule (Dec 4 audit): Accounting on the sites, no Xero. No Xero or QuickBooks link; each site keeps its own books.
- Done when: each live business produces its own statements from its own ledger.
- Added Done when (Dec 4 audit): no Xero code in any repo; each site has a books page.

### REQ-053 Read each brand's earlier build before rebuilding
- Status: done
- Proof: Checked Dec 23 2026: docs/handoff/old-features.md is on all eight main branches. Earlier: Dec 20 docs/handoff/old-features.md (Kept with path, Dropped with reason, Planned with release) in all 8 brands (Ajar 89, AdRunners 79, Boook 96, BuyBack 65, CleanGuys 83, PiggyBank 59, TokenRocket 79, Zillions 101)
- Test: each brand's scripts/check-old-features.mjs (npm run check:old-features in CI)
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "for zillions and clean guys and buyback program and ad runners and book you looked at the previous things that were built before building and Token Rocket. Like you looked at the GitHub stuff, right?"
- Rule: Before rebuilding a brand, read its earlier GitHub build and keep its features.
- Done when: each repo has an inventory of old features, each marked kept or dropped.

### REQ-054 Guide, academy and investor deck per business
- Status: done
- Proof: Checked Dec 23 2026: guide, academy and deck exist in all eight and learn:check runs in every ci.yml or check script. Earlier: Dec 20 every brand has docs/guides/src, docs/academy and src/content/deck.ts; learn:check (guide buttons exist, deck valid) now runs in CI on all 8 (added for Boook, BuyBack, TokenRocket in the REQ-053 PRs)
- Test: kit learn.mjs check in each brand CI
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "Make an academy and guide and investor deck for each of those businesses"
- Rule: Every business has its own guide, academy and investor deck, kept accurate per release.
- Done when: each repo has all three and a check that every guide button exists.

### REQ-055 Mobile text fits; What's new and Report a bug on every build
- Status: done
- Proof: Checked Dec 23 2026: the 360 px widget test runs in all eight; live on Ajar, Boook, CleanGuys and Zillions. Earlier: kit 0.38.1 (Dec 19, REQ-1273 sweep): bin/portal-widgets-width.mjs opens a signed-in portal page at 360 and 1440, checks the What's new and Report a bug buttons and fails when either dialog reaches past the window (0.38.1 signs in with __Host- cookies). Every brand runs it per staff role and is on the kit bug report: Ajar PR 87, CleanGuys 80, Zillions 99, TokenRocket 76, PiggyBank 57 (migration 0054), AdRunners 77 (0069, old table and door cases kept), BuyBack 62 (0084, native bug report screens, phone menu fix), Boook 92 (0081, crew can now see What's new), all merged Dec 19. Live after the brand deploys.
- Test: each brand's widget e2e or smoke step (for example zillions tests/e2e/portal-widgets.spec.ts, boook tests/smoke/run.ts) and its bug report DB test
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "on mobile, there’s a bunch of things that don’t show up properly, like the what’s new and report a bug thing. The text is just going off on the sides. Make sure to implement all of these for all the Elmash builds."
- Rule: Each build has the What's new and Report a bug features, with no text off the screen on phones.
- Done when: an e2e test at 360 px shows both with no overflow on each build.

### REQ-056 Rewards, photo editor and other CarmaCars changes go to every site
- Status: done
- Proof: Checked Dec 24 2026. Rewards on every site that sells to the public: Boook 0036 (points, tiers, birthday and holiday savings), Zillions 0050, Ajar 0069, BuyBack 0045, CleanGuys 0096 (PR 100), AdRunners 0080 (repeat advertiser saving, PR 97), TokenRocket client referral rewards (REQ-068 addendum). PiggyBank sells no service of its own to discount yet. Photo editor on every site where people list products: Boook 0096 (PR 111), BuyBack, Ajar photo renders. Not used where photos are proofs or evidence: Zillions, CleanGuys, AdRunners. AdRunners, BuyBack and TokenRocket go live with their domains (REQ-061).
- Test: adrunners db/tests/50_repeat_rewards.sql, cleanguys db/tests/34_client_rewards.sql, boook.ca db/tests/58_photo_edit.sql
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "make sure these changes go across all of the websites too and all of those sites are ready to deploy" / "And did you build this photo editing stuff for all of the websites as well?"
- Rule: Rewards (tiers, birthday and holiday discounts) and the photo editor are ported to every site that sells to the public or shows products; every site stays deploy-ready.
- Done when: each repo has them and passes its checks.
- Asked (added): Dec 4 16:14
- Owner (Dec 4): "there's a lot of stuff to port over to all of the Almash builds, but it doesn't seem like you're working on that either."
- Added Rule (Dec 4): every CarmaCars platform change since the Nov 28 port is ported to every build, worked continuously; status and order in docs/almash-port/status-2026-12-04.md.
- Added Done when (Dec 4): each brand's port log names the CarmaCars commit it is ported through, no older than one week.

### REQ-057 Almash uses its own Airwallex account
- Status: in progress
- Proof: Dec 25 2026 07:00 UTC: a repeated refund returns the first one (almash PR 392, live as kit 0.60.3); refund and dispute messages are read in one place in the kit (almash PR 401); Ajar records them and counts a wallet refund once (PR 126, 0162); AdRunners answered them with an error and never recorded them, fixed in PR 106; CleanGuys refund with a lost answer is safe to check again, live (PR 111, 0137). The card keys wait for the owner.
- Test: packages/kit airwallex.test.ts, packages/kit/src/sql/tests/04_payments.sql, infra/tests/live-check.test.sh; cleanguys db/tests/19_job_money.sql, src/server/refund.test.ts
- Asked: Dec 4 10:10 (recorded Dec 4 from the chat audit)
- Owner: "Almash will use its own airwallex account"
- Rule: The Almash businesses take card payments through their own Airwallex account, separate from the CarmaCars account (TokenRocket stays on crypto wallets).
- Done when: each Almash build that takes cards is set up with the Almash Airwallex account and no CarmaCars keys.

### REQ-058 almash.ca serves the site; domain redirects
- Status: in progress
- Proof: Checked Dec 24 2026: almash.ca and www serve the site and the Almash Auto domain shows the renamed page with a button to carmacars.ca. Open: ontarioboard did not answer (its exact ending is not recorded anywhere) and the owner's personal domain is not checked; both need their DNS at the registrar (owner).
- Test: GAP (domains)
- Asked: Nov 13 and Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "Almashauto needs to just be a page that says Almash auto became carmacars and a button that leads to carmacars ... Ontarioboard and [the owner's personal domain] should go to Almash.ca" / "Why is almash.ca showing a random menu of shit, isn’t it my domain??" / "Automash Auto doesn’t exist anymore. It became Karma Cars."
- Rule: almash.ca and www serve the Almash site (no parking page). The Almash Auto domain shows "Almash Auto became CarmaCars" with a button to carmacars.ca. The other named domains redirect to almash.ca. Almash Auto is not an active brand. The owner's name never appears publicly.
- Done when: each domain resolves as stated.

### REQ-059 Register and add the remaining domains to Cloudflare
- Status: done
- Proof: accounts-check run 51710959699, Dec 25 2026: boook.ca is active on our Cloudflare. For the owner: register buybackprogram.ca (the registry shows no owner); give tokenrocket.ca name servers (it is registered and has none); adrunners.ca belongs to someone else, so AdRunners needs another name. All three are in the click list of docs/owner/brand-setup-matrix.md. Going live on them is REQ-066.
- Test: .github/workflows/accounts-check.yml
- Asked: Nov 29 13:41 (recorded Dec 4 from the chat audit)
- Owner: "30 Cloudflare or not registered yet"
- Rule: adrunners.ca, boook.ca, buybackprogram.ca and tokenrocket.ca are either on Cloudflare or not registered; register the missing ones and add them to Cloudflare.
- Done when: each is active on Cloudflare, or listed for the owner to register.

### REQ-060 Every deployment is tested
- Status: done
- Proof: Checked Dec 23 2026: deploy-brand.yml reads the brand's own workflow first and refuses a deploy job that does not need the full checks or can run after a failed one (almash PR 326); the Dec 23 deploys show the check and the live check passing. Earlier: every brand ci.yml has `deploy: needs: check` (TokenRocket and AdRunners `needs: [check, native]`); deploy-brand.yml verifies /api/health from the server and from outside and rolls back on failure.
- Test: infra/tests/deploy-needs-check.test.sh
- Asked: Dec 4 16:28
- Owner: "Make sure that every deployment is being tested."
- Rule: nothing deploys to an Almash business without the full check job passing (text, lint, types, unit, database suite, build, smoke, contract, SEO, e2e, audit), then a live smoke test after the deploy that rolls back on failure. [skip ci] on work commits is fine; the release run is never skipped.
- Done when: a CI test fails any ci.yml whose deploy job does not need the check job, and each brand's first deploy shows the check and the live check passing.

### REQ-061 Every CarmaCars train 2 change goes to every Almash build, and every build goes live
- Status: joined
- Joined: REQ-150 (Jan 2 2027): docs/almash-port/carry-over.json is the one list of every CarmaCars change for each business
- Proof: not started
- Test: to be added with the work
- Asked: Dec 5 03:08
- Owner: "After testing, make sure every single thing gets applied to all of the Almash builds, and all of the Almash builds go live."
- Rule: once CarmaCars train 2 (release/train2) is tested and live, every train 2 change is ported to every Almash build (REQ-001), each build passes its full check job, and each build is deployed to the Almash server (REQ-060 gate), with the Vercel project of each brand deleted on its go-live day. Timing is agreed with the CarmaCars deploy thread. Ports are prepared against release/train2 before it ships.
- Done when: a port record per brand lists every train 2 change as ported or not applicable, and every brand answers /api/health from the server with its schema marker.

### REQ-062 All email goes through Amazon SES, no Resend
- Status: done
- Proof: Checked Dec 23 2026: no code reads RESEND_API_KEY and every CLAUDE.md and GO_LIVE says Amazon SES only (brand PRs ajar 109, zillions 117, cleanguys 95, boook.ca 107, adrunners 92, tokenrocket.ca 90, buybackprogram.ca 79, piggybank 71, live on the four live brands Dec 23). Earlier: kit 0.3.0 (almash PR 27) removes the Resend sender and fallback; the server-health alert uses SES (PR 25, 26).
- Test: kit outbox.test.ts and ses.test.ts, SQL suite 03_email_routing
- Asked: Dec 5 03:11
- Owner: "Why are we using resend? Shouldn't everything be through Amazon SES?"
- Rule: every Almash email, marketing included, is sent through Amazon SES. No Resend account, key or code path in any build. Never Cloudflare Email.
- Done when: every brand runs kit 0.3.0 with its upgrade migration applied, no RESEND_API_KEY is read anywhere, and each brand's CLAUDE.md and GO_LIVE notes say SES only.

### REQ-063 Switch every Almash domain to the server as soon as its deploy is healthy
- Status: in progress
- Proof: server-dns workflow (check, apply, rollback) and deploy-brand.yml health check.
- Test: server-dns check for the app before apply
- Asked: Dec 5 05:06
- Owner: "why havent they been switched, do it."
- Rule: for each brand whose server deploy passes its live check, run server-dns check, then apply (auto rollback on a failed health check through Cloudflare). Never switch a brand whose deploy failed. Delete that brand's Vercel project the day it is switched.
- Done when: all 8 domains and the hub answer from the Almash server through Cloudflare, infra/server/live lists them, and no Almash Vercel project remains.

### REQ-064 Every Almash brand takes cards through Airwallex on one joint Almash account
- Status: in progress
- Proof: CarmaCars REQ-741 (migration 5730) is the model to port.
- Test: GAP
- Asked: Dec 5 05:07
- Owner: "make sure theyre all using airwallex and theres a joint almash account for airwallex"
- Progress: kit 0.4.9 adapter, routes and browser box built (docs/almash-port/airwallex.md); per-brand wiring open.
- Rule: one joint Almash Airwallex account serves every brand except where a brand needs its own legal entity. Stripe is not used (closed). Port the CarmaCars Airwallex adapter, webhook, refund and ledger code to each brand's payments module; brands without card payments (BuyBack pays out by e-Transfer) take it only for what they charge.
- Done when: every brand that takes money uses Airwallex in live mode with its webhook verified, and the brand docs name Airwallex instead of Stripe.

### REQ-065 Shared Quo line with Twilio extensions behind it
- Status: not started
- Proof: CarmaCars staff extensions design (REQ-543 to 548) is the model to port.
- Test: GAP
- Asked: Dec 5 05:19
- Owner: "well almash shares a line across all businesses other than carmacars so extensions should be for shared staff or specific staff"
- Rule: one shared Almash Quo line serves every brand except CarmaCars. Twilio extensions (ported from CarmaCars) sit behind it for staff shared across brands or staff specific to one brand. One joint Almash Twilio account. Greetings never name a brand.
- Done when: the Almash Quo key and webhook are connected in the hub, the Twilio account exists with extension numbers, and a call to the line reaches a shared or brand extension.

### REQ-066 Every Almash domain on our Cloudflare and our server, registered, Netfirms issues fixed
- Status: in progress
- Proof: adrunners.ca, boook.ca, buybackprogram.ca and tokenrocket.ca are not zones in the Almash Cloudflare account (certs step error 1010); almash.ca, zillions.ink, cleanguys.ca and ajar.rent are.
- Test: server-dns check lists every domain as proxied and healthy
- Asked: Dec 5 06:45
- Owner: "Switch them to our server and our Cloudflare and if they're not registered then register them. I remember u telling me there's issues with TokenRocket and zillionsofficial from netfirms. Fix that too"
- Rule: every Almash domain is a zone in the Almash Cloudflare account, its registrar nameservers point to Cloudflare, and DNS points at the Almash server. A domain that is not registered is registered; the purchase click is the owner's. The Netfirms DNS and certificate problems for tokenrocket.ca and the old zillionsofficial domain are fixed by moving their DNS to Cloudflare.
- Done when: server-dns apply is live for every brand, the Origin CA certs exist for all domains and wildcards, and each registrar shows Cloudflare nameservers.

### REQ-067 Role agents know every Almash business and handle the shared line and the hub
- Status: in progress
- Proof: Dec 25 2026 10:10 UTC: the three hub agents are on and passed their quizzes. No real shared-line item has been seen yet. Earlier: hub migration 0019, hub/src/app/api/agent, agents/ (runner, build-knowledge, roles); CarmaCars REQ-781 is the model.
- Test: hub/db/tests/21_role_agents.sql, agents/agent.test.mjs
- Asked: Dec 5 07:06
- Owner: "Make sure they're well trained on all Almash businesses too"
- Rule: the role agents (Claude Code on the office PC, on the owner's subscription, never an API key) work for every Almash brand except CarmaCars and PiggyBank. Each brand's academy (lessons and quiz) and its master spec and owner docs are built into one handbook on the office PC from the brand repos (never committed here, they hold plans). Each agent takes every brand's quiz for its role before it can be switched on, and again when a brand's content changes. Escalations come from the shared Almash line (a thread that no person answered, a customer the site's model could not answer) and from the hub (an Admin or staff "Ask an agent"). The agent reads the thread and what the hub knows, answers from the brand's handbook, writes a draft reply and a note on the thread, and hands back to a person for anything that sends a text, moves money, or changes a setting. Site AI stays on the server's own model.
- Done when: an Admin can switch an agent on only after it passed every brand quiz of its role, a missed call or an unanswered text on the shared line queues for an agent, the agent's draft and note appear on the thread, and every run is logged.

### REQ-068 Every Almash build is as good as CarmaCars or better
- Status: in progress
- Proof: Dec 25 2026: CleanGuys live: quote form, estimate, after the job, weather, live map, one menu (migrations 0119 to 0135). Earlier: parity matrix docs/almash-port/parity-matrix.md; hub and site gaps in docs/almash-port/parity-gaps.md (hub 0020: /unanswered, /search, /whats-new, /reports; site 0023 live chat and on-site search)
- Test: hub db/tests/22_parity_desks.sql; site db/tests/09_chat.sql, src/features/search/items.test.ts, smoke chat checks (hub and site part only; brands open); cleanguys db/tests/99_quote_details.sql, 37_after_the_job.sql, 37_weather.sql, 99_live_map.sql
- Asked: Dec 5 09:32
- Owner: "Make sure every Almash build is just as nice if not nicer than the CarmaCars build in terms of features and processes and flows and interactive aspects and layout and pages and search-ability"
- Rule: for each brand, every CarmaCars capability that fits that business exists and works, adapted to the business (nouns, words, branding, no CarmaCars names). Nicer is allowed, worse is not. Covers features, processes, flows, interactive parts, layout, pages and search. Copy CarmaCars code and adapt; never build from scratch. Heroes, games, SEO pages, email map and the port rounds belong to their own threads.
- Done when: the parity matrix has no open gap per brand that fits the business, each gap closed by a merged PR with tests, and every page of every brand is checked on phone and desktop.

#### Addendum to the parity rule (Dec 5 09:39)
- Owner: "There's a lot of gaps, not just that. Fill them"
- Rule: the gap list is every difference, not only the top ones. Walk every CarmaCars portal, page, flow, process, admin tool and interaction against each brand's real behaviour, record each gap in docs/almash-port/parity-matrix.md, and build them all. Parts that do not fit the business are marked "not applicable" with a reason, never silently skipped.

### REQ-069 Every Almash brand: better home heroes, better games, better animations
- Status: in progress
- Proof: Dec 25 2026: CleanGuys live (PR 106). Earlier: packages/kit/src/fx (game sound with one mute, confetti, motion.css); each brand's hero and games, with before and after screenshots in the project thread.
- Test: packages/kit/src/fx/fx.test.ts; each brand's own suite; Lighthouse and the phone checks in each brand's CI.
- Asked: Dec 5 14:27
- Owner: "The hero's on each Almash brand can be more interesting and better laid out and the games can be better built and so can the animations"
- Rule: each brand's home hero has its own look and a layout that works on phone and desktop, built from the design kit and style guide (text never squished, buttons smooth). Games are original, smooth, with scoring where the game has one, sound with a mute switch, a responsive layout and no jank; the prize is still drawn by the database. Animations use transform and opacity, never shift the layout, and stop with prefers-reduced-motion and the Pause animations control. No Vercel, no paid AI API.
- Done when: every brand's hero, games and animations are upgraded on its default branch, checked on phone and desktop, with the brand's suite green.

#### Addendum to REQ-068: TokenRocket client referral reward (Dec 5 13:07)
- Owner: "Let's say 5 or 10. Just think like a founder"
- Decision: 5 percent of what the referred client pays, because token margins are thin. It is an Admin setting (`referral.client_reward_bp`, 500) and can be raised to 10 percent (1000) later.
- Done when: TokenRocket records client referral rewards at 5 percent and an Admin can change the rate in Settings.
- Proof: TokenRocket migration 0054 (merged Dec 5). Test: `db/tests/24_company_documents.sql` last assertion.

### REQ-070 SEO pages for every business to the extent of CarmaCars
- Status: in progress
- Proof: Jan 2 2027: every page type that fits is built in every brand; Ajar shows its place facts with sources (PRs: ajar 254, boook.ca 239, zillions 235, cleanguys 204, adrunners 181, buybackprogram.ca 138, tokenrocket.ca 171, piggybank 142), and sunrise is right outside Toronto time (kit 0.126.2). Open by rule: review pages wait for real reviews; French waits until Google keeps the English pages, decided Jan 2, the owner can change it. Earlier: Dec 25 2026: CleanGuys live (PR 106). Earlier: Checked Dec 24 2026 against the Dec 5 gap matrix: comparison pages, intent pages, Search Console sync and IndexNow are now in every selling brand (for example adrunners compare and for, boook.ca compare and for, cleanguys versus and get, tokenrocket.ca compare, zillions compare and for). Open: public review pages wait for real reviews; French outside BuyBack is an owner decision; Ajar place facts not used yet.
- Test: the brand's SEO audit (almash-seo-audit in CI) and a coverage test over its page list
- Asked: Dec 5 14:24
- Owner: "U haven't built all of the SEO pages for each business to the extent that we built them for CarmaCars, fix that"
- Rule: each brand gets every SEO page type CarmaCars has that fits its business (place pages, service by place pages, entity pages, guides, comparisons, reviews, price pages, languages where the market needs them, sitemaps by family, structured data, internal links, Search Console sync, IndexNow, the quality gate and the copy lint), built from the brand's own real data, with its own branding. No invented facts: a missing fact leaves its sentence out. Page text comes only from the server's own model. No Vercel, no Workers AI, no paid AI API. Nothing from CarmaCars or other brands appears in a brand's pages.
- Done when: the brand's gap matrix row shows every applicable page type built or an owner-input reason it is not, the brand's audit and tests pass, and the PR is merged.

### REQ-071 SEO page counts reach billions, every neighbourhood, for every business
- Status: done
- Proof: Checked Dec 23 2026: the grid test of each brand measures its count (Boook, TokenRocket, PiggyBank and BuyBack 3 to 5 billion, Zillions over 2, AdRunners over 1, CleanGuys Ontario only by the owner's place rule); Ajar's is measured on the server (job page-counts). The owner then set the cap of 5 billion pages per business (REQ-084), which every grid test holds. Earlier: per-brand seo-plan.md (page grids); branch claude/seo-pages-dec5
- Test: each brand's grid test (src/lib/seo*/grid.test.ts, adrunners tests/unit/seo-grid.test.ts)
- Asked: Dec 5 20:49
- Owner: "How is it that few when I've told you that I want it for every single neighborhood? It doesn't make sense that it's that little. It should be like in the billions, if not trillions of pages."
- Rule: every brand's page families get the full place dimension (every Canadian neighbourhood and city, plus world states marked coming soon where the brand does not serve them), crossed with every entity, modifier and comparison that fits the business, rendered on demand from data like CarmaCars: sitemap indexes by family, 50,000 URL files, IndexNow, and the long-tail gate. Place facts come from real sources only (GeoNames, OSM, census). Where the brand does not serve a place, the page says coming soon and states no invented facts.
- Done when: each brand's page count query shows its grid size, sitemap indexes list every family, and the audit and coverage tests pass.

### REQ-073 Every Almash brand has a phone app, built the same way
- Status: done
- Proof: Checked Dec 23 2026: the native contract check runs in all eight builds and passed on each one's last pull request; the owner list is docs/almash-port/native-apps-owner-steps.md. Store release is REQ-021 and REQ-044. Earlier: packages/kit/bin/native-app-check.mjs and native-app-scaffold.mjs (one contract, run in every brand's CI); each brand's apps/<brand>-native, docs/apps/native-publish.md and .github/workflows/apps-native.yml; the combined owner list in docs/almash-port/native-apps-owner-steps.md.
- Test: node scripts/check-native-app.mjs passes in all brands; each brand's native job (type check and API client tests) and push tests.
- Asked: Dec 5 17:59
- Owner: "If all Almash website builds are done, then do the app builds too"
- Rule: each brand gets the CarmaCars-style app (Expo, real native screens on the site's mobile API, phone alerts through Firebase, app links, biometric unlock), built from one shared contract, not eight bespoke builds. Everything up to the store and account steps is built; Apple, Google Play, Expo and Firebase accounts are the owner's, under Almash Corp, and are given as one combined short list.
- Done when: every brand passes the contract check on its default branch, and the owner list is delivered.

### REQ-074 Googlebot never meets a server error on any Almash site
- Status: done
- Proof: Checked Dec 23 2026: the kit self-healing page with the crawler card is in all eight; the watch is live on Ajar, Boook, CleanGuys and Zillions; the other four carry it to their first deploy. Earlier: kit sql/crawl-watch.sql.tmpl, infra/lib/crawl.sh (read by `almash heal`), kit heal "Search engine crawlers" card; docs/changes/2026-12-06-req785-crawler-watch.md; per brand: its crawl-watch migration
- Test: kit sql/tests/20_crawl_watch.sql, infra/tests/crawl.test.sh, kit src/heal/heal.test.ts; each brand's DB suite
- Asked: Dec 6 01:17 (CarmaCars REQ-785)
- Owner: "Monitoring google bigquery is very important so that u can make sure that the Google bots r never hitting server errors so that their bot traffic for our sites increases"
- Rule: the server counts every answer to a verified Googlebot or Bingbot per minute, keeps 35 days, raises an incident the same minute a crawler meets a 5xx or a slow answer, runs the safe fix (restart the website, end idle database connections) and escalates what no fix clears. Admin > Self-healing shows it. Search Console's BigQuery export holds only clicks and impressions (no crawl data), so it is set up only to see the result.
- Done when: every brand's Admin > Self-healing shows the crawler card from live data, the deploy applies each brand's migration, and `almash heal` reports crawler minutes.

### REQ-075 Button motion from the owner's reel on every brand (CarmaCars REQ-788)
- Status: done
- Proof: Checked Dec 23 2026: wired in all eight in their own colours; the four live brands are deployed with it. Earlier: kit src/ui/button-motion.css and button-motion.tsx (kit 0.4.10); per brand: its wiring PR
- Test: kit src/ui/button-motion.test.ts; each brand's design check and a 375 and 1440 screenshot pass
- Asked: Dec 6 03:12 (CarmaCars REQ-788, CarmaCars head bd923765; exact words are in CarmaCars docs/owner/requirements.md)
- Owner: button interactions taken from a reel he sent (the coordinator relayed it without his exact words)
- Rule: a spotlight glow follows the pointer on buttons, the primary button has a small magnetic pull, large primaries have a 3D press ledge, a working button (`aria-busy`) shows a progress bar, and a quiet button draws its underline in. Mouse and full motion only: phones, coarse pointers, reduced motion and the pause control keep plain buttons. Each brand sets its own ledge and glow colours.
- Done when: every brand shows it on its own buttons in its own colours, checked at 375 and 1440 wide, and the live brands are deployed.

### REQ-077 No paid GitHub Actions minutes; every Almash repo safe to be public
- Status: in progress
- Proof: this entry; docs/changes/2026-12-06-actions-minutes.md (run counts, causes); history scrubbed on all 9 almashdev repos Dec 6; server address and host key moved to the SERVER_HOST and SERVER_KNOWN_HOSTS secrets; the kit text check refuses a server address in a public variable (PR 354, kit 0.55.0)
- Test: packages/kit/src/lint/hosting-check.test.ts (server address only); GAP for the history scan, run by hand Dec 6
- Asked: Dec 6 03:20 to 03:28
- Owner: the account had used 1,807 of 2,000 included Actions minutes ("This is a problem"); then "Let's make everything public for now, I might need to switch to blacksmith at some point though"; then "Do this for all builds obviously"
- Rule: no Almash repo spends paid Actions minutes. Repos go public only after a full-history scan: no secrets, no owner name, no origin address, no account numbers. Waste is cut (superseded runs cancelled, no double CI on push and PR, no full CI per branch push). `runs-on` stays one value per workflow so a move to Blacksmith or a self-hosted runner is a one-line change.
- Done when: all 9 repos are public (owner clicks Change visibility), a month of runs stays under the free allowance, and `runs-on` is a single value in each workflow.

### REQ-078 One owner for every shared feature: the kit is installed, not copied (CarmaCars single-owner work)
- Status: done
- Proof: Dec 25 2026 07:00 UTC: the nightly copy of uploaded files is live for all eight sites (almash PR 388, run 51722785106), so Zillions needs no change of its own; crash recovery is one kit part (PR 401). Earlier: Dec 25 2026: uploads are kept in a server folder inside the nightly backup on seven sites (almash PRs 369, 377, 381); Zillions still needs its own change. Earlier: Checked Dec 23 2026: no brand repo holds packages/kit; all eight install the kit by tag; the word Helcim is left only in comments, a list of banned words and old immutable migrations. Earlier: docs/almash-port/single-owner.md (line counts per repo: 8 brands 1,276,873 to 1,021,132 lines, -20%); kit releases kit-v0.5.1 (package, push, native-app bins), 0.6.0 (ledger, native helpers), 0.7.0 (Helcim removed), 0.8.0 (store app shell), 0.10.0 (prize games, motion, page loader, phone alerts card; brand merges BuyBack 32, Ajar 44, CleanGuys 45, Boook 50, Zillions 66, -4,559 brand lines), tagged by .github/workflows/kit-release.yml; brand merges Dec 6: AdRunners 43, TokenRocket 43 and 44, Zillions 62, Boook 43, BuyBack 31, PiggyBank 29, Ajar 43, CleanGuys 43
- Test: packages/kit/src/package.test.ts (every export, bin and compiled file), src/push/fcm.test.ts; each brand's full local suite before its merge; infra/tests/files-kept.test.sh; infra/tests/files-backup.test.sh
- Asked: Dec 6 03:23 to 03:53
- Owner (Dec 6 03:23, about CarmaCars): "R we doing single owner architecture? Look through our code base and look for examples of that and try to cut down the code base in like half. Make sure we don't have split architecture for the same things"
- Owner (Dec 6 03:28): "Do this for all builds obviously"
- Owner (Dec 6 03:52): "Don't rebuild a feature everywhere it has to be used."
- Rule: a feature is built once and reused everywhere it is needed. For Almash that means it lives in the kit (packages/kit in this repo) and each brand only configures it (its words, colours, settings, data). Brands install the kit at a pinned version tag (`kit-vX.Y.Z`, a kit-only commit with the built `dist/`) and never commit a copy. Features first built in one brand (games, push, app shell cards, motion, OAuth callbacks, ledger, native-app scripts) move into the kit. Retired providers leave the code (Helcim; Airwallex is the one card provider; TokenRocket and PiggyBank stay crypto-only). Every brand gets a dead-code and duplicate sweep. Nothing a user can do today is lost.
- Done when: no brand repo holds packages/kit, the moved features exist once in the kit, Helcim appears in no repo's code, every brand's full suite passes after its switch, and the before and after line counts are recorded.

### REQ-079 Only mandatory tests, quick CI, and an AI review that fixes reds (CarmaCars REQ-789)
- Status: in progress
- Proof: Dec 26 2026 20:15 UTC: no real AI review has run yet. All nine almashdev repos skip it because the CLAUDE_CODE_OAUTH_TOKEN secret is not set, while the check shows green (an earlier line that cleanguys PR 106 got a real verdict was wrong: job 159864704361 says skipped). The normal checks did run. Earlier: Dec 23 2026: one CI run per pull request in all eight and the AI review job runs in each, but it reports skipped: it needs the owner's CLAUDE_CODE_OAUTH_TOKEN secret. Earlier: kit template packages/kit/src/ci/ci.yml (no run on push to main); per brand ci.yml: no run on push to main (the pull request ran the check), Lighthouse off the gate, phone-width and crawl-every-role specs removed (zillions, cleanguys, adrunners, tokenrocket.ca). AI review and fix: one reusable workflow .github/workflows/ai-review.yml with .github/ai/guard.sh and review.md, called by the `ai` job of this repo's ci.yml, the kit template and the 7 hub brands; PiggyBank keeps a vendored copy (standalone)
- Test: all 9 trim PRs passed their pull request CI and merged Dec 6 (Zillions check 17 min to 5 min). AI review and fix: .github/ai/guard.sh self-tested (passes an allowed fix; refuses CI edits, changed or reused migrations, deleted or focused tests, commits without the trailer); the first live AI run waits for the owner's CLAUDE_CODE_OAUTH_TOKEN secret on each repo (GAP until then)
- Asked: Dec 6 03:34
- Owner (Dec 6 03:34, CarmaCars thread): "U need to implement in the cicd, an ai code review to do all testing and fix them all before deployment. The test suite is also insane, u need to cut it down a lot and make sure only the mandatory rules. The whole testing process needs a thorough review"
- Owner (Dec 6 03:54): "please make sure that you have trimmed all of our tests and make sure our CI/DC is very smooth and quick."
- Rule: the same as CarmaCars REQ-789: only tests that guard money, security and privacy, migrations and data, sign-in and roles, owner rules and the critical flows gate a deploy; one CI run per change (the pull request), not two; Lighthouse, page-width and crawl checks are reports, not gates.
- Done when: every brand's CI runs once per pull request with only mandatory tests, and the AI review and fix jobs (reused from one workflow in this repo) run on every brand.

### REQ-080 TokenRocket and PiggyBank have the most SEO pages after Ajar (coins, reasons, features, places)
- Status: done
- Proof: Checked Dec 23 2026: both serve the coin by reason by feature by place grid; both measure between 3 and 5 billion addresses in crypto.test.ts, under the owner's 5 billion cap. Earlier: kit module packages/kit/src/crypto-coins (the shared coin list); the grids in each brand repo (REQ-071 family)
- Test: src/lib/seo-grid/crypto.test.ts and grid.test.ts in tokenrocket.ca and piggybank
- Asked: Dec 6 05:51
- Owner (Dec 6 05:51, TokenRocket thread): "Token Rocket and Piggy Bank should have a lot of pages because they work literally anywhere. And there's a lot of different types of cryptocurrency, so it can get indexed. Like another multiplier could be all of the different types of cryptocurrency. And then another multiplier could be all the reasons why you might want, our service. So for Token Rocket, it's crypto marketing. And for Piggy Bank, it's non-KYC'd charge cards or debit cards or credit cards, whatever you want to call it. And then another multiplier is one of our features maybe, or information about us or something like that. I'm sure you can figure it out, but that has to have the most indexed pages out of all of them because those ones rely the most on just organic traffic."
- Update (Dec 6 05:53, coordinator, after the owner asked for Ajar to be first): Ajar has the most pages; TokenRocket and PiggyBank are next, each above Zillions and BuyBack.
- Rule: every cryptocurrency of one shared open list, times every reason to want the service, times every feature or fact about the brand, times every place worldwide. Each page has real, distinct text and follows the writing rules; the quality gate decides what is in a sitemap and what is noindex. Both brands stay crypto-only (no Airwallex cards).
- Done when: both brands serve the grid, report measured page counts, and each total is above Zillions and BuyBack.

### REQ-081 SEO pages are organized visual data layouts, on every brand (CarmaCars REQ-815)
- Status: done
- Proof: Checked Dec 23 2026: every SEO family draws the kit board (seo-viz imports in all eight) and almash-seo-overflow runs in every build with 0 problems. Earlier: packages/kit/src/seo-viz (VizBoard, VizCard, VizFaq, stat tiles, score dial, columns and bars, swatches, dated rows, spec tiles, chips; viz.css with the brand's accent), kit 0.9.0; per brand: its SEO page renderer switched to the board; no text off the screen (0.14.0): viz.css wraps long words and stacks phone tables, bin/seo-overflow.mjs
- Test: packages/kit/bin/seo-overflow.mjs (almash-seo-overflow: every SEO page shape at 375 and 1440, with a long word added, no sideways table on a phone), run by each brand in CI and after deploy. The board look: screenshots (REQ-079).
- Asked: Dec 6 05:58; overflow rule Dec 6 08:02
- Owner: "Currently, the SEO pages for Karma Cars look like just a bunch of FAQs. When I asked you to make it into a very organized and aesthetic icons and info and graphs and infographics with all of the data and the data points. But right now it just looks like AI slop. You can clean it up and make it more aesthetic. And do that across all the businesses, not just Karma Cars." Dec 6 08:02: "Make sure you're using reusable components, because in sections like the SEO page for Chevrolet rental near me, the text floods off the side of the screen, which should never happen. That's a layout issue. That is awful, and I don't want to ever see that again, and I want to ever repeat that to you again."
- Rule: every brand's programmatic SEO pages lead with their data as pictures: key figures in an "At a glance" band, then one card per topic with its icon, stat tiles, charts, swatches or dated rows, then its text; the questions compact at the foot. All text, structured data, internal links and headings stay. One implementation in the kit (`@almash/kit/seo-viz`); a brand only maps its page data to sections and sets `--vz-accent`.
- Done when: every brand's SEO page families render the kit board at 375 and 1440 with no sideways scroll, and no brand keeps its own copy of the blocks. Every brand runs almash-seo-overflow in CI and after each deploy with 0 problems.

### REQ-082 Every marketplace brand's SEO attracts both sides; supply pages stay discreet (except Boook and Ajar)
- Status: done
- Proof: Checked Dec 23 2026: supply pages have their own trees; the menu tests of CleanGuys (src/components/menu.test.ts:10), Zillions and BuyBack refuse a link to them; Boook (/owners, /list-your-property) and Ajar (/lend, /earn) show both sides. Earlier: BuyBack PR 33 (/buy tree, data cards on sell pages), Zillions PR 65 (/shops tree, data board on customer pages); each has a test that fails when a customer page links the supply tree (CleanGuys, Boook, Ajar still to build)
- Test: cleanguys src/components/menu.test.ts, zillions src/features/layout/menu.test.ts, buybackprogram.ca src/lib/seo/buy.test.ts
- Asked: Dec 6 06:53
- Owner: "Just a reminder that Clean Guys also has to attract people that want free leads, right? And Book has to attract people that have boats and have properties and have vehicles that they want to rent out through us. Or they have entertainment, tourist-facing businesses. And Ajar has to attract people to post their stuff as well as to rent their stuff. Buyback has to attract people that want to buy phones as well as sell phones. And Zillions has to attract print shops as well as people that want merch. But you have to do all of these discreetly so that nobody's aware of one or the other. Except for Book and Ajar. Those are okay for people to know about one or the other existing."
- Rule: CleanGuys also attracts cleaners who want leads; Boook also attracts owners of boats, properties and vehicles and entertainment and tourist businesses; Ajar also attracts people who post items; BuyBack also attracts phone buyers; Zillions also attracts print shops. For CleanGuys, BuyBack and Zillions the supply-side pages are separate page families and URLs with their own sitemap files and no link, mention or shared navigation between the two sides, and no mention in the other side's copy, structured data or footers. Boook and Ajar may show both sides openly. Each supply-side family is approved by the owner (multipliers and data blocks) before it is built, and stays within the approved page counts. Related: REQ-071, REQ-081.
- Done when: each supply-side family exists on its own URL tree, a test fails if a customer-side page links to or names the supply side (CleanGuys, BuyBack, Zillions), and Boook and Ajar show both sides.

### REQ-083 The public menu: balanced across CarmaCars and every Almash brand
- Status: done
- Proof: Checked Dec 23 2026: all eight menus use the kit menu and pass validateMenu; Ajar and Zillions gained Places and Contact, TokenRocket gained Contact (brand PRs ajar 109, zillions 117, cleanguys 95, boook.ca 107, adrunners 92, tokenrocket.ca 90, buybackprogram.ca 79, piggybank 71, live on the four live brands Dec 23).
- Test: kit src/site-menu/rules.test.ts, each brand's menu test
- Asked: Dec 6 06:54
- Owner: "There are a lot of menu items on Karma Cars' menu, but very few on the rest of the builds. You either have too many menu items on the Karma Cars menu or not enough on the rest of the builds. Figure out which it is and resolve it."
- Rule: CarmaCars has 7 top-level items plus Contact, which is within the norm (at most 7); the brands have 3 to 6 and miss pages that sell. One shared menu in the kit (@almash/kit/site-menu): short top level, groups as dropdowns, each brand configures its items, a test per brand runs validateMenu. CleanGuys, BuyBack and Zillions never link the supply side (REQ-082); Boook and Ajar show both sides.
- Done when: every brand's public menu is built from the kit component, passes validateMenu, shows at 375 and 1440 without overflow, and links its services, places, how it works, pricing or fees, guides, FAQ and contact where those pages exist.

### REQ-084 The Almash story says Ajar is live and Almash Auto became CarmaCars
- Status: done
- Proof: Checked Dec 23 2026: both milestones read on the live almash.ca home page and /about. Earlier: site/src/features/home/timeline.ts
- Test: GAP (copy only; checked by screenshots at 375 and 1440)
- Asked: Dec 6 07:06
- Owner: "make sure the main Outmatch website with a storyline has something in it at some point that states that a jar has started, it's live, and also that Outmatch Auto has become Karma Cars."
- Rule: the timeline on the home page and /about lists Ajar as live and in beta testing (owner Dec 6 07:07: "it should be in beta testing right now") and Almash Auto becoming CarmaCars. Only dates the repos prove are used: Ajar sits in 2026 (live in beta, Dec 2026, per the coordinator), the CarmaCars entry sits in 2026 (CarmaCars repo created Oct 2026). No personal name.
- Done when: both milestones show on / and /about at 375 and 1440 on almash.ca.

### REQ-085 A quiet blog on every brand except PiggyBank, human in voice, linking the other businesses (CarmaCars REQ number from the deploy thread)
- Status: done
- Proof: packages/kit/src/blog (lint, link plan, prompt, pipeline, store, pages, sitemap, SQL template blog.sql.tmpl); per brand: config, routes, migration, starting posts
- Brands (all merged Dec 6): CarmaCars REQ-824 (migration 6180), CleanGuys 47, Boook 53, AdRunners 51, BuyBack 38, TokenRocket 51, Zillions 71, Ajar 52 (migration 0101), all on kit-v0.13.4. Almash parent site: PR with migration 0026, 7 starting posts, links to the 6 brands that fit (never CarmaCars or PiggyBank). Needs LLM_URL and LLM_MODEL in each server env for model-written posts.
- Test: packages/kit/src/blog/blog.test.ts, test-sql.sh (blog template), each brand's blog test
- Asked: Dec 6 07:05
- Owner: "I also need you to build a blog section for each of the businesses, including Caramel Bars, except for Piggy Bank, that references a bunch of stuff about how the businesses work, but it's not like easily accessible to the public person that looks at the website. These are just for SEO purposes, and it's also for backlink purposes, because I want these blogs to reference the other businesses as well several times, so that there are blog posts that seem like they're written by humans, not by AI, and it generates backlinks for the other businesses."
- Rule: the blog lives at /notes, in no menu, with one quiet footer link and its own sitemap file. Posts explain how the business works, in a human voice (kit lint: banned machine words, no long dashes, varied rhythm, numbers only from facts, no first-person testimonials). One implementation in the kit; a brand sets its config (personas, topics with facts, link targets). Cross-links follow the link-scheme rules: a budget per post (30% carry none, never above 3), only businesses that share a subject with the post, once per business per post, descriptive varied anchors (an anchor at most twice per business), links inside sentences only, no sidebar or footer link blocks, no other site linked. Never PiggyBank, never a supply side (REQ-082). The byline is the team, with no invented person, history or photo. The pipeline writes at most one post per 3 days on the server's own model and publishes only what passes the lint. This supersedes docs/handoff/SEO_STRATEGY.md section 6 rule 3 (one link per page) for the blog only; programmatic pages stay link-free.
- Done when: every brand except PiggyBank serves /notes with its starting posts at 375 and 1440, the sitemap lists them, the lint passes on every post, and the pipeline job is wired.

### REQ-086 Almash AI: plain code first, then one paid API (CarmaCars REQ-835 and REQ-836)
- Status: in progress
- Proof: Dec 25 2026: the AI service answered 200 from the live server with the shared key. Open: one chat answer read on each site. Earlier: Checked Dec 25 2026: AI_API_KEY and CLOUDFLARE_ACCOUNT_ID are set on the server for Ajar, Boook, AdRunners, CleanGuys and Zillions. Open: one live answer read on each of them. Earlier: Checked Dec 23 2026: no brand reads LLM_MODEL or calls Anthropic; five brands chat on rulesAgent, Boook and BuyBack answer from their FAQ in plain code; notes and assistants use the kit adapter; the server's own model was removed (almash down ai). Open, owner: AI_API_KEY. Earlier: packages/kit/src/chat/rules.ts (the chat planner in plain code, rulesAgent), packages/kit/src/ai/index.ts (one adapter: the paid API first, Ollama only while LLM_URL is set), blog/ask.ts aiAsk; per brand: chat on rulesAgent, notes on aiAsk
- Test: packages/kit/src/chat/chat.test.ts (rules), packages/kit/src/ai/ai.test.ts
- Asked: Dec 7 01:16 UTC and 01:24 UTC (Toronto Dec 6 20:16 and 20:24)
- Owner: "Most of the stuff you had the AI doing, like the chat assistant and the ID checks and whatever else you had the AI doing, could be done with code. Please try to do your best to do that." And: "Figure out what the best option is. I think it’s Kimi but maybe it’s Cloudflare idk and if we have a paid plan then we should dissemble the local model"
- Rule: code first. Live chat on every brand answers from escalation words, FAQ entries and the rules planner first; a message no rule understands goes to the website's AI, then the agents, then a person (REQ-142, Dec 26 2026). A model runs only where code cannot (blog writing, the staff assistant, photo reads). Provider is Cloudflare Workers AI (CarmaCars REQ-836 decision, docs/owner/ai-provider.md there); it is settings, never code: AI_API_KEY with CLOUDFLARE_ACCOUNT_ID, or AI_API_BASE for Kimi or any OpenAI-compatible provider, AI_TEXT_MODEL, AI_VISION_MODEL. The server's own model (LLM_URL) is only a fallback while it is still installed, then it is removed. No Anthropic or Gemini API.
- Done when: no brand reads LLM_MODEL, calls Anthropic, or lets a model answer in chat before the code did (REQ-142); every brand's notes job and assistant use the kit ai adapter; the Almash server runs no Ollama once AI_API_KEY is set.

### REQ-087 Floating popups never overlap: the discount game popup and the chat popup (CarmaCars and every Almash brand)
- Status: done
- Proof: Checked Dec 23 2026: almash-float-overlap runs in all eight builds with 0 problems. Earlier: packages/kit/src/ui/float.css and bin/float-overlap.mjs; every brand imports float.css and runs the check (Ajar tests/e2e/run.mjs, Boook tests/smoke/run.ts, PiggyBank tests/lint/smoke.mjs, the rest in scripts/check-all.sh or CI), code check Dec 7
- Test: kit bin/float-overlap.mjs (almash-float-overlap), run in each brand's CI at 375 and 1440
- Asked: Dec 7 01:34
- Owner: "also the discount game popup and chat popup overlap in a lot of the almash builds"
- Rule: one shared floating-layer rule in the kit (@almash/kit/ui/float.css). Corner launchers (chat, game badge, help) sit in numbered slots of their corner so they stack and never touch. A modal (the game popup) hides every launcher while it is open, and an open chat panel hides the other launchers. Brands mark their widgets with data-ak-float, data-ak-slot and data-ak-modal; they do not position them on their own. A CI check fails when two visible fixed parts overlap, or when a launcher is drawn over an open modal. Cookie bars are exempt (they leave on a tap).
- Done when: on every brand and CarmaCars the game popup and the chat popup never overlap at 375 and 1440, the shared rule is installed from the kit, and the check runs in each brand's CI.

### REQ-088 Payouts through Airwallex on every brand with payouts, approved by an Admin (CarmaCars REQ-793; not TokenRocket, not PiggyBank)
- Status: done
- Proof: Checked Dec 23 2026: AdRunners, Ajar, Boook, BuyBack, CleanGuys and Zillions run runAirwallexPayouts and each has db/tests/99_payouts_airwallex.sql. The live Airwallex account is REQ-057. Earlier: packages/kit/src/sql/airwallex-payout.sql.tmpl, packages/kit/src/payments/airwallex-payout.ts (kit 0.15.0), packages/kit/src/security/field-crypto.ts (kit 0.16.0, owner chose encrypted bank numbers in each brand, Dec 7 03:18 UTC); brands adopt it per PR
- Test: db/tests/99_payouts_airwallex.sql in the six brands
- Asked: Dec 7 02:32 UTC (coordinator, for the owner: "Then do the Almash kit payouts port ... excluding TokenRocket and PiggyBank")
- Owner: CarmaCars Dec 6 03:57 UTC: "if the bank debit fails, then it goes out of the next payout"; payouts run automatically through Airwallex once approved.
- Rule: one kit module, brands configure. A payout is sent only after an Admin approves it, to the payee's verified Canadian bank account, claimed once under a row lock with its own request id (a retry never makes a second transfer). No verified account, or the switch off, keeps the manual e-Transfer To do. TokenRocket and PiggyBank have no Airwallex and are left out.
- Done when: AdRunners, Ajar, Boook, BuyBack, CleanGuys and Zillions each apply the template, run runAirwallexPayouts from their tick, let payees give a bank account and let an Admin verify it and approve payouts, with a DB test each.

### REQ-089 No sideways scrolling on any page of any Almash brand
- Status: done
- Proof: Checked Dec 23 2026: almash-page-width runs in all eight builds with 0 problems. Earlier: packages/kit/src/ui/float.css (overflow-x: clip) and bin/page-width.mjs, run by every brand's check (same places as REQ-087), code check Dec 7
- Test: kit overflow check (page wider than the window fails) at 375 and 1440 on every brand, over many pages
- Asked: Dec 7 03:43 UTC (Toronto Dec 6 22:43)
- Owner: "a lot of the almash builds r built weirdly like u can scroll sideways when u shouldnt be able to"
- Rule: no page is wider than the window at 375 or 1440 (scrollWidth equals clientWidth, nothing pushes the page sideways). One shared fix in the kit (a global guard plus the check); the check opens many pages of each brand, not only the home page.
- Done when: every brand's pages, public and portal, fit the window at 375 and 1440, and the check runs in each brand's CI over a page list.

### REQ-090 The real CleanGuys logo everywhere
- Status: done
- Proof: Checked Dec 23 2026: CleanGuys shows its logo in the tab, header, phone app icon and shared links. The same check on the others found the site builder's icon on Boook, AdRunners and TokenRocket, another brand's icon in the TokenRocket app, a plain Z in the Zillions app and shared links with no picture on seven sites: all fixed (brand PRs ajar 109, zillions 117, cleanguys 95, boook.ca 107, adrunners 92, tokenrocket.ca 90, buybackprogram.ca 79, piggybank 71, live on the four live brands Dec 23). Earlier: CleanGuys public/icon.svg, apple-icon.png, logo-on-light.png and apps/cleanguys-native/assets/icon.png show the house and heart logo (looked at Dec 7); no automated check yet
- Test: packages/kit/src/lint/component-rules.test.ts (placeholder-icon), packages/kit/src/seo/seo.test.ts, each brand's smoke check that /og is a PNG
- Asked: Dec 7 03:43 UTC
- Owner: "the icon for cleanguys isnt even the actual logo"
- Rule: the favicon, the app icon, the store icon, the share image and the header use CleanGuys' actual logo, not a placeholder. Other brands are checked the same way.
- Done when: CleanGuys shows its real logo in the tab, the header, the phone app icon and shared links.

### REQ-091 The discount game sits bottom left, the chat bottom right, on every brand
- Status: done
- Proof: Checked Dec 23 2026: the corner rule is part of almash-float-overlap and passes in all eight builds; TokenRocket and PiggyBank have only the chat. Earlier: kit bin/float-overlap.mjs:54-60 fails when the chat (data-ak-kind=chat) is not bottom right or the game not bottom left, at 375 and 1440. Every brand's CI check job runs it unconditionally: Ajar tests/e2e/run.mjs:487 (scripts/check-all.sh), Boook tests/smoke/run.ts:106, CleanGuys and BuyBack scripts/check-all.sh, Zillions scripts/e2e.sh, AdRunners scripts/e2e.ts, TokenRocket scripts/smoke.ts:270, PiggyBank tests/lint/smoke.mjs:166 (TokenRocket and PiggyBank have chat only). All eight check jobs passed Dec 19 (REQ-055 PR runs; Zillions, AdRunners, CleanGuys logs print 0 problems). Done after the brand deploys and a live check
- Test: kit float-overlap check also fails when the chat launcher is not at the bottom right or the game badge not at the bottom left
- Asked: Dec 7 03:43 UTC
- Owner: "the discount game thing should be on the bottom left but its not and the chat should be on the bottom right and its not"
- Rule: the game badge and card are at the bottom left; the chat launcher and panel at the bottom right. Supersedes the stacking of the game badge above the chat in REQ-087; the no-overlap rule stays.
- Done when: on every brand at 375 and 1440 the game is bottom left and the chat bottom right, checked in CI.

### REQ-092 The discount game is a variety of games that cycle, like CarmaCars
- Status: done
- Proof: Checked Dec 23 2026: six brands pick the next game and remember the last one, each with a rules test. Earlier: each brand with a game picks the next kind and remembers the last one (nextGame in Ajar, Boook, CleanGuys, BuyBack; nextKind in Zillions; LAST in AdRunners); TokenRocket and PiggyBank have no discount game, code check Dec 7
- Test: per brand test that consecutive plays pick different games from the kit set
- Asked: Dec 7 03:43 UTC
- Owner: "its not a variety of games that cycle through"
- Rule: the discount game shows different games on different visits, cycling through the kit's set (wheel, scratch, slots, dice and the rest), as CarmaCars does; the prize is still drawn by the database.
- Done when: every brand's game picks from the full set and a visitor sees a different game on the next visit.

### REQ-093 Every Almash brand has its own email addresses without buying another Workspace account or user
- Status: in progress
- Proof: accounts-check run 51710959699, Dec 25 2026: mail routing is on for ajar.rent, boook.ca, cleanguys.ca and zillions.ink, and almash.ca keeps Google; adrunners, tokenrocket and buyback wait for their domains (REQ-059). SES records: ses-dns run 47754297897. Design: docs/server/brand-email.md.
- Test: each brand domain has MX (Cloudflare Email Routing), SPF, 3 SES DKIM records and DMARC; a test email to hello@ and to billing@ lands in info@almash.ca; an app email from the brand shows DKIM pass for the brand domain
- Asked: Dec 7 02:55
- Owner: "info@Almash.ca is already a Google workspace account. Figure out the best way to map out the rest of the Almash brand emails without buying another workspace account or user" (Almash has its own AWS account)
- Rule: inbound for every brand domain goes through free Cloudflare Email Routing to the one existing mailbox info@almash.ca; no new Workspace user or seat. Outbound is Amazon SES on the Almash AWS account, one verified identity per brand domain, so each brand's mail carries its own domain and branding. Desks (hello@, billing@, privacy@ and the brand's own) are routing rules, never mailboxes.
- Done when: all brand domains follow docs/server/brand-email.md and the test above passes for each.

### REQ-094 Every Almash brand app is the website, app-optimized and fully native
- Status: in progress
- Proof: Jan 2 2027 10:20 UTC: every page of every brand app was opened on the iPhone Simulator for iPhone, iPad and iPhone Duo and looked at (REQ-120); the parity check runs in each CI. Waits for: one walk of each app on a real phone with its first store build. Earlier: Dec 25 2026: CleanGuys runs the parity and the style check in CI. Earlier: Dec 23: every website page of all 8 brands maps to a native screen (Ajar went from 7 to 166), and each brand's CI runs the kit parity check. Left: build and walk each app on a phone against the site, page by page.
- Test: kit bin/native-parity-check.mjs in each brand's CI
- Asked: Dec 7 08:13 UTC
- Owner: "Like I want it to be exactly like the website but app optimized" and "All animations and ui and ux and functionalities and portals and everything should be in the app builds too"
- Rule: each brand app has every page, text, image and button of its website, every animation, UI and UX detail, every function and every portal including Admin and staff, built natively (no WebView, no link to the site). Logic, tokens, motion and components shared through the kit (build once); brands configure. Reuses the CarmaCars app foundation patterns. Extends REQ-073, whose small shell is the start, not the goal.
- Done when: each brand's parity matrix is complete and checked in CI, and a phone walkthrough matches the site page by page.

### REQ-095 One notification pill replaces every toast on every brand (CarmaCars REQ-842)
- Status: done
- Proof: Checked Dec 23 2026: confirmations show in the pill in all eight; codes and links stay on the page; the old toast code is gone (brand PRs ajar 109, zillions 117, cleanguys 95, boook.ca 107, adrunners 92, tokenrocket.ca 90, buybackprogram.ca 79, piggybank 71, live on the four live brands Dec 23). Earlier: packages/kit/src/ui/pill.ts and pill.css (one Dynamic Island style pill: spring morph with CSS linear(), success, error with Retry, loading to done, progress, link; swipe up to dismiss, tap to pin, hover pauses; reduced motion fades only); ui/toast.ts and native/AppShell.tsx (app alerts) show in it
- Test: packages/kit/src/ui/pill.test.ts, fits-pill.test.ts, the Ajar and Zillions browser tests
- Asked: Dec 7 02:55 Toronto, an Instagram reel link from the owner (https://www.instagram.com/reel/DfuE3puo50n/, the "dynaura" Dynamic Island style toast demo); coordinator: build our own, no dependency, for the site, portals, kit and apps
- Owner: (link only, no words)
- Rule: one pill at the top of the screen, never a stack; a new message morphs it. Build once in the kit, brands only import `@almash/kit/ui/pill.css`.
- Done when: every brand imports pill.css on the kit tag that carries it, its confirmations and app alerts show in the pill at 375 and 1440, and the brand's old .ad-toast and .as-toast CSS is removed.

### REQ-096 One compact cookie bar for every brand: OK is easy, it never lingers, it is small
- Status: done
- Proof: Checked Dec 23 2026: all eight show the kit CookieBar; no brand has its own any more. Earlier: packages/kit/src/ui/CookieBar.tsx, cookie-bar.css, cookie-bar-logic.ts (kit 0.19.0); brands switch after the kit tag
- Test: packages/kit/src/ui/cookie-bar.test.ts; each brand's e2e finds the bar at 375 and 1440 with no overflow
- Asked: Dec 7 (via the CarmaCars cookie thread, CarmaCars REQ-830)
- Owner: "OK is easier to click than opt-out, it stays open too long, it is too big."
- Rule: a compact bar at the foot, 34rem at most; OK is the main button and "needed only" a small link, both always visible. A notice region (Canada, when the brand knows the region) counts the visit as consent when the bar shows and closes it on a scroll of 120px, a new page or after 3 to 6 seconds. An ask-first region assumes nothing and shrinks the bar to a small Cookies chip after 8 seconds that reopens it. One implementation in the kit; a brand sets wording, storage, and regions. No em dashes.
- Done when: all eight brands show the kit bar at 375 and 1440 without overflow and the bar never lingers.

### REQ-097 Native staff apps: step-up at the hub, and a demo login for App Review
- Status: in progress
- Proof: kit 0.20.0 (sso: `beginSignIn({fresh})`, `readFlowCookie().minSfa`, `verifyAssertion({minSfa})` refuses `stale_second_factor`; `DEMO_ROLE` never passes `moneyAllowed`); hub/src/app/sso/authorize/route.ts (fresh=1 asks the second step again through app.second_factor_since); hub/db/migrations/0022_step_up_and_demo.sql (demo account, one switch `demo.enabled`, expiry, boook demo_reviewer role only); hub/scripts/demo-reviewer.mjs; docs for the reviewer in the Boook app review note
- Test: packages/kit/src/sso/sso.test.ts; hub/db/tests/24_step_up_demo.sql
- Asked: Dec 7 (Boook native app round 2, via the coordinator)
- Owner: "exactly like the website but app optimized" (REQ-094); Apple review needs a staff login that shows the staff portals
- Rule: a brand's money step-up (`/sso/start?fresh=1`) makes the hub ask for the second step again and the brand refuses a reused one. The demo login is Boook-only, a fictional dataset, no money, fixed second-step code from the hub env (HUB_DEMO_2FA_CODE), expires in 30 days at most, off until the owner runs `demo-reviewer.mjs on`, and ends every demo session when switched off. Nothing is created in production by the code.
- Done when: brands bump to kit 0.20.0, the hub is deployed, Boook declares the demo_reviewer role in /meta, and the owner has provisioned and switched on the account for review.

### REQ-099 Hub role agents run on the Agent SDK with Haiku, billed to the plan's API credits (CarmaCars REQ-855)
- Status: in progress
- Proof: Dec 25 2026 10:10 UTC: running on the Almash server with one limit of $10 a month for all of Almash, enforced in code (almash PR 405, status run 51753940323). Earlier: agents/sdk-runner.mjs (shared runner and spend ledger, identical to the CarmaCars file), agents/agent.mjs, agents/package.json, agents/README.md, agents/agent.env.example
- Test: agents/sdk-runner.test.mjs, agents/agent.test.mjs; agents/sites.test.mjs
- Asked: Dec 11 2026 (owner, "Yes" to switching the role agents from `claude -p` on the subscription to the Claude Agent SDK on Haiku, billed to the $200 a month of API credits of his Ultra plan)
- Owner: "Yes"
- Rule: reverses the "subscription only, no API key" line of REQ-067 for these agents only. Model is a setting (`ALMASH_AGENT_MODEL`, default `claude-haiku-5-5`); the key is `ALMASH_ANTHROPIC_KEY` (the owner pastes it). Credits do not roll over and requests stop when they run out, so the runner alerts the hub at 75% and 90% (migration 0025), stops new work at 90% and hands waiting items to people. Role limits are unchanged: the agents write a note and a draft only.
- Done when: with the key set, `node --env-file=agent.env agents/agent.mjs --once` takes a waiting item on Haiku and finishes it; at 90% of the credit a waiting item is handed back with the reason. Owner steps open: claim the credits, make the key, set the $190 Console spend limit, paste the key.

### REQ-100 iPad screenshots for every native brand app from one shared workflow
- Status: done
- Proof: Checked Dec 23 2026: CleanGuys ran ipad-shots.yml green on Dec 11 (twice) with the shots artifact. Earlier: .github/workflows/native-shots.yml (reusable); each brand calls it with its own screen list
- Test: the green CleanGuys ipad-shots runs of Dec 11
- Asked: Dec 11 2026 (owner tablet rule via the coordinator: "Go", shared and reusable)
- Owner: "Yes, do it now (the owner's tablet rule, Dec 11)": the brand apps support iPad and fold widths and need iPad screenshots.
- Rule: build once; a brand adds only a caller workflow with scheme and screen list. Simulator build, no secrets, placeholder Firebase file on the runner.
- Done when: CleanGuys runs it green and the PNGs are the `shots` artifact; other brands add a caller.

### REQ-101 Every removed page redirects once to its closest live page (CarmaCars REQ-858)
- Status: done
- Proof: Dec 25 2026: AdRunners: two more removed families (door jamb, direct mail) redirect (PR 104). Earlier: Checked Dec 23 2026: each brand answers its cut route families through its retired-page rule: Ajar, BuyBack, PiggyBank page files, AdRunners, Boook, TokenRocket src/lib/seo-grid/retired.ts, CleanGuys src/lib/seo/retired.test.ts, Zillions src/lib/seo/places.ts:102. Earlier: packages/kit/src/seo/removed-pages.ts (nearestLive, removedAnswer, removedResponse, checkRedirects), README row in packages/kit/src/seo/README.md; each brand's own REQ names its cut route families and test
- Test: packages/kit/src/seo/removed-pages.test.ts; adrunners tests/unit/retired-pages.test.ts
- Asked: Dec 11 2026 (owner, via the coordinator, CarmaCars REQ-858: "Make sure that's done every single time from now on")
- Owner: "Make sure that's done every single time from now on"
- Rule: every removed, merged or cut page on any brand answers ONE permanent redirect to its closest live page (parent country, state or province, or the page it was merged into); 410 only when nothing relevant exists; redirected URLs are never in a sitemap; no chains (a target is never itself removed). Next.js server components send 308 (`permanentRedirect`), route handlers and the proxy send 301; both are permanent. Every future cut ships with its redirects in the same change.
- Done when: the kit is tagged and each of the eight brands redirects every cut route family with a test, is merged, and is deployed.

### REQ-102 The hub role agents run on the Almash server, not an office PC (CarmaCars REQ-1148)
- Status: in progress
- Asked: Dec 13 2026 21:08 UTC (owner: "Since we're using the Claude Agents SDK with Claude API credits, can't it run on the cloud?")
- Owner: "Since we're using the Claude Agents SDK with Claude API credits, can't it run on the cloud?"
- Rule: the hub role agents (REQ-067, REQ-099) run as the container almash-agents on the Almash server. .github/workflows/agents.yml runs install, keys, status, academy, once and stop (infra/server/agents.sh). The agents' staff accounts and hub keys are made on the server (hub 0027 app._agent_setup_make: one non-admin role in each live business, no password that can match, never CarmaCars or PiggyBank) and the keys never leave it. The brand repos the agents learn from are public and are kept current inside the container every 6 hours. The only owner step is the Anthropic key as the repository secret ALMASH_ANTHROPIC_KEY (the same key as CarmaCars). The plan's $200 monthly credit is shared: the Almash agents pause at 90% of $50 (ALMASH_CREDIT_USD), CarmaCars at 90% of $150. Role limits are unchanged: a note and a draft on the thread, never a send, money or a setting.
- Proof: Dec 25 2026 10:10 UTC: the agents run in the almash-agents container on the Almash server (status run 51753940323). Earlier: hub/db/migrations/0027_agent_setup.sql, infra/agents/ (Dockerfile, docker-compose.yml, run.sh, make-keys.sh), infra/server/agents.sh, .github/workflows/agents.yml, agents/agent.mjs (ALMASH_STATE_DIR)
- Test: hub/db/tests/21_role_agents.sql (0027 block)
- Done when: agents.yml status shows the container up with every key set, agents.yml academy passes every quiz, agents.yml once takes an item, and each role is switched on in the hub.
- Hold (Dec 14 2026 01:14 UTC, owner: "just leave the Almash agents off for now up until the Karma Cars one is fully trained, and then we can use whatever learnings to change for the Almash ones."): every Almash agent stays switched off. The runner is installed, trained and signs in (agents.yml once, Dec 14), but no role is switched on until every CarmaCars agent has passed its academy and run live, and what that teaches is applied to the Almash agents first. Dec 14 CarmaCars learnings, applied: (1) an academy run is a quiz audit: CarmaCars agents failed only where a quiz had two right options or a lesson did not teach the answer (CarmaCars migration 6800); the Almash runner now logs each missed question with the answer given and expected, so a brand's academy is fixed instead of retried. (2) A switched-on agent answered a read-only staff request correctly within two minutes and changed nothing (CarmaCars AG-1001).
- Hold lifted (Dec 25 2026): the agents of Ajar, Boook, CleanGuys and Zillions are on since then (REQ-050).

### REQ-103 Port every CarmaCars change to the Almash builds (CarmaCars REQ-1177)
- Status: joined
- Joined: REQ-150 (Jan 2 2027): docs/almash-port/carry-over.json is the one list of every CarmaCars change for each business
- Proof: Dec 26 2026 09:00 UTC: every ported change is live on Ajar (0222), Boook (0222), CleanGuys (0184) and Zillions (0172) and on main in AdRunners, BuyBack and PiggyBank. Open: TokenRocket PRs 118 to 121 (waiting for an iPhone build on a Mac) and AdRunners 134. Signed-in Admin pages seen on test copies only, no real payment, microphone and saved pages not tried on a real phone. Proof table: docs/almash-port/carmacars-port-dec22.md. Earlier: Dec 26 2026 02:00 UTC: docs/almash-port/carmacars-port-dec22.md, section Dec 24 to Dec 26 (almash PR 505). Live: faster live map and many bug report pictures (ajar 159, cleanguys 135, boook.ca 152, zillions 156), claim your page on Ajar and Boook, what the customer owes on Boook and Zillions (boook.ca 152, zillions 161). Merged, not launched: BuyBack, PiggyBank, AdRunners. Open: tokenrocket.ca 117, ajar 157, adrunners 125 and five port items. The signed-in live map is not checked on the live sites. Earlier: docs/almash-port/carmacars-matrix-dec18.md (179 CarmaCars REQs asked Dec 6 to 14: 84 KIT, 95 N/A). Dec 19 ports: kit 0.40.0 (PR 293: upsell, AppleRelayNote Hide My Email note, mail-auth check, chat hold lines; CarmaCars 1065, 1142, 1145) merged on Ajar 88, Boook 93, CleanGuys 81, Zillions 100, AdRunners 78, TokenRocket 77, BuyBack 64, PiggyBank 58; Lens kit 0.41.0/0.41.1 (PR 294, 295; CarmaCars 1096, 1097) on Boook 94, CleanGuys 82, TokenRocket 78. Lens waits for a cookie consent notice on Ajar, Zillions, BuyBack and AdRunners; not on PiggyBank. The Zillions quantity upsell is built (zillions src/lib/pricing/engine.ts, src/features/editor/CanvasEditor.tsx, src/server/mobile/commerce.ts). Open: the automatic first reply (CarmaCars 6780), the mail-auth check in the CI of seven brands
- Test: GAP (a matrix is a document; each KIT build adds its own test)
- Lens (CarmaCars REQ-1096, REQ-1097, Dec 19): kit 0.41.0 `lens` and `sql/lens.sql.tmpl` (recordings, heat maps, rage and dead clicks, AI-channel visits, Watch page on a live visitor). Test: packages/kit/src/lens/model.test.ts, packages/kit/src/sql/tests/25_lens.sql. Brand wiring PRs follow.
- Asked: Dec 15 2026 08:08 UTC (owner, relayed by the coordinator)
- Owner: "you need to port over all the changes you've done to Karma Cars to the other builds."
- Rule: every shipped CarmaCars REQ is classed KIT, BRAND or N/A; each KIT one is built once in @almash/kit and live on all brands (PRs only, threads may merge green Almash PRs).
- Done when: the matrix shows every KIT row live on all eight brands.
- Proof update (Dec 19): kit 0.40.0 builds three KIT rows once: upsell (REQ-1065, `upsell`), Hide My Email (REQ-1142, `forms/apple-relay`, `almash-check-mail-auth`) and chat instant reply (REQ-1145, `BrandChat.hold`). Test: packages/kit/src/upsell/upsell.test.ts, packages/kit/src/forms/apple-relay.test.ts, packages/kit/src/chat/chat.test.ts. Brand wiring PRs follow.

### REQ-104 boook.ca and ajar.rent list every CarmaCars car through a public fleet API, attributed (CarmaCars REQ-1193)
- Status: done
- Proof: CarmaCars PR 40 (/api/public/fleet); packages/kit/src/fleet-source (fetchFleet, FleetCars, kit 0.33.0). Live check Dec 22: the public fleet API returns 159 cars for each ref; boook.ca/cars-for-rent and ajar.rent/cars-for-rent list 159 cars with "Booked through CarmaCars.ca"; 14 sampled links (7 per ref) answered 200 on the matching car page with the ref tag kept
- Test: packages/kit/src/fleet-source/source.test.ts; CarmaCars web/src/features/fleet-api/map.test.ts
- Asked: Dec 15 2026 08:08 UTC (owner, relayed by the coordinator)
- Owner: "book.ca and ajar.rent need to have all of the vehicles from caramacars.ca via an API or something, and they have to say that all of the car-related bookings on those platforms are from karmacars.ca."
- Rule: a public read-only fleet API on carmacars.ca (no plates, no VINs) and a kit module render the cars on Boook and Ajar with "Booked through CarmaCars.ca", a ref link and a canonical to carmacars.ca.
- Done when: both sites list the cars and a click lands on the right car page with the ref tag.

### REQ-105 Ajar region rules, rental business data, free accounts and lead re-routing (CarmaCars REQ-1194)
- Status: done
- Proof: Dec 26 2026 09:05 UTC: businesses that may be invited went from 477 to 572 in Ontario on Boook (1,204 to 1,484 in Canada) and from 430 to 516 on Ajar (almash PR 518). No invitation has been sent. Earlier: Checked Dec 23 2026: live on ajar.rent: rental businesses across the Toronto area are listed and refresh weekly; the end to end request is db/tests/99_zz_sourcing_chase.sql. Emails to those businesses stay off until the owner approves them after a legal check. Earlier: Ajar PR 92 (migration 0114_sourced_businesses_lead_chase: region routes, OSM import, unclaimed free accounts, /account/leads, /claim, lead chase in the minute tick; claim email held off by the setting sourced_claim_email_on)
- Test: Ajar db/tests/99_zz_sourcing_chase.sql (Ottawa end to end with a test request; Toronto routing), src/integrations/osm/query.test.ts
- Asked: Dec 15 2026 08:08 UTC (owner, relayed by the coordinator)
- Owner: "a jar.rent should say that all of the property related rentals and all of the boat related rentals for the Greater Toronto area r through book.ca. and car related rentals only for the Greater Toronto Area are done through karmacars.ca. But for all other regions, it should just be as normal for a booking platform / listing platform. a jar.rent really needs to start scraping data of rental related businesses in every single region in Canada, USA, and start inputting their inventory and creating a free account for any of them and all of them with all of their inventory on it, and email them with their account link and tell them that they're getting free leads, and give them a dashboard where they can see their leads and notify them whenever they get a request for their item. However, if a renter is requesting an item which is not getting responded to, then it should automatically request a similar item from a different person after a short period of time. And it should just go on and on up until somebody responds to that."
- Rule: GTA routing rules live; per region sourced data, unclaimed free accounts, lead dashboard, notifications, automatic re-request of a similar item after a wait. No claim email leaves until the owner approves the legal check and the warmed sending domain (decision card Dec 18). Dec 22 2026 (owner: "1 yes", to "Can I turn it on for Toronto-area businesses, with no emails sent to them yet?"): the import is on for the Toronto area only. Dec 23: Overture Maps is the second open source (Ajar PR 105, server job sourcing-overture), same limits, doubtful entries hidden. It repeats by itself: almash-sourcing.timer asks each Thursday and imports a new monthly release once; the Admin setting sourcing_on turns it off.
- Asked: Dec 26 2026 05:17 UTC, about 10 invitations a day (owner): "10 a day isn't enough". Rule: 25, 50, 100, then 200 a day on Ajar and on Boook, one step after each day with invitations; more than 3 in 100 returned or complaints above 1 in 1,000 stop it; no business gets both within 30 days (kit 0.97.0, `almash job ajar invites-compare`). Sending starts when Amazon's bounce and complaint reports arrive.
- Done when: one region works end to end with a test request.

### REQ-106 BuyBack iPhone price database with offer and listing prices (CarmaCars REQ-1198)
- Status: in progress
- Proof: BuyBack PR 60 (migration 0081: app.market_sample, app.market_prices, offer 0.60 and listing 0.90 as settings, eBay Browse API, own buys, manual Marketplace sample, market tick 05:20) and PR 63 (Dec 19: Kijiji source src/integrations/market/kijiji-parse.ts with robots.txt and one page per model, migration 0085 market_admin: pinned prices, staff sample cap, /admin/market-prices and /staff/market-prices on web and app). Owner step: EBAY_CLIENT_ID and EBAY_CLIENT_SECRET. Live after the BuyBack deploy; check the first kijiji_added count
- Test: BuyBack db tests market prices and market admin, unit kijiji-parse tests
- Asked: Dec 15 2026 08:08 UTC (owner, relayed by the coordinator)
- Owner: "You need to scrape Facebook Marketplace for the average price of every single storage of every single year of iPhone to put that database on the BuyBook program website, and then generate the offer price for all of those phones, which should be at like 60% off of the retail price, and then the listing price should be at like 10% below the retail price."
- Rule: a price table per model and storage (median, spread, sample size, source), refreshed weekly; offer and listing factors are Admin settings (default offer 0.60 and listing 0.90 of the market median, to confirm). Source chosen by decision card Dec 18 because Marketplace scraping breaks Meta terms.
- Done when: every model and storage has a price, an offer and a listing price, refreshed weekly.

### REQ-107 AI spend alert and stop on every brand that pays for AI (CarmaCars REQ-861)
- Status: done
- Proof: packages/kit/src/sql/ai-spend.sql.tmpl, packages/kit/src/ai/spend.ts (kit 0.34.0); source CarmaCars migrations 6254 and 6380 and web/src/integrations/ai/api.ts
- Test: packages/kit/src/sql/tests/23_ai_spend.sql (9 pass), packages/kit/src/ai/spend.test.ts
- Asked: Dec 11 2026 (owner, CarmaCars REQ-861: "I think you should alert me at $5 spend, because it's not really worth more than $5"); ported under REQ-103
- Owner: "I think you should alert me at $5 spend, because it's not really worth more than $5"
- Rule: each paid AI call is recorded with its cost; at the alert line one To do opens; at the stop line background AI waits until next month while a person's live chat keeps running. Defaults here: alert US$20, stop US$40 (owner, Dec 6; a row an Admin may change; CarmaCars uses US$5 and US$6).
- Done when: each brand that has AI_API_KEY records calls and asks the guard, on kit 0.34.0 or later.
- Proof update (Dec 18): kit 0.35.1 wired and merged on Boook, Ajar, TokenRocket, CleanGuys, AdRunners, Zillions and BuyBack (PiggyBank makes no AI call). Test: each brand db suite and unit tests green in CI.

### REQ-108 Reply watch and Reply channels matrix on every brand (CarmaCars REQ-1173)
- Status: done
- Proof: Checked Dec 23 2026: the watch, its tick job and Admin > Reply channels are in all seven brands and the hub; live on Ajar, Boook, CleanGuys, Zillions and the hub. AdRunners, TokenRocket and BuyBack carry it to their first deploy. Earlier: kit 0.36.0 (PR 283: sql/reply-watch.sql.tmpl, reply-watch module); kit 0.37.0 (Dec 19, REQ-1273 sweep): app.reply_watch_row() trigger each brand configures on its chat_message and phone_message tables, a conversation reopens on a new message; brand wiring PRs follow. Hub texts (Dec 19): kit 0.39.0 To do hooks (app.reply_todo_open, app.reply_todo_close; a reply closes the To do) and comms noReplyNeeded (STOP, START, codes, automatic replies); hub migration 0028_reply_watch_texts (template applied, hooks write hub.todo, app.reply_watch_row on hub.comms_event, an answered call counts as a reply), minute tick runs app.reply_watch, owner page /reply-channels with ReplyChannelsTable, guide docs/guides/hub-reply-channels.md. Merged Dec 19: almash PR 291 (hub texts, kit 0.39.0); brand chat PRs Boook 91, Ajar 86, CleanGuys 79, Zillions 98, AdRunners 76, TokenRocket 75, BuyBack 61. Live after the hub and brand deploys. Earlier: source on the carmacars branch claude/project-thread-xoirlj: migration 7220 (app.reply_channel_matrix, reply_probes, daily probe, alert rule reply_channel_dead), migration 6780 (app.inbound_ack, app.lead_unanswered, job_lead_reply_watch), web/src/server/reply-channels.ts, web/src/features/reply-channels
- Test: packages/kit/src/sql/tests/24_reply_watch.sql, hub/db/tests/27_reply_watch.sql, packages/kit/src/comms/comms.test.ts
- Asked: Dec 15 2026 (owner, CarmaCars REQ-1173); passed on Dec 18 by the CarmaCars reply-channels thread
- Owner: "Almash: the same ack and watch for each brand"
- Rule: build once in the kit. One watch alerts when a text, email or chat message gets no reply in 10 minutes (the window is a setting). The Reply channels matrix page shows each channel's health in every brand's Admin. Brands configure which channels exist; no per-brand copies.
- Done when: the kit ships the watch and the matrix page and every brand with those channels has them live.

### REQ-109 Admin setup tasks done for every Almash brand, not only CarmaCars (CarmaCars REQ-1183)
- Status: done
- Proof: Checked Dec 23 2026: docs/owner/brand-setup-matrix.md covers nine sites with one click list; its clicks are the owner's. Earlier: docs/owner/brand-setup-matrix.md (8 brands plus almash.ca by every admin task, each cell Done with evidence, Not applicable, Owner click or Check needed; one owner click list)
- Test: GAP (a document)
- Asked: Dec 15 2026 (owner, CarmaCars REQ-1183, relayed by the coordinator)
- Owner: "All the miscellaneous admin tasks, like submitting to indexing pages and creating ChatGPT business profiles and Google business profiles and creating emails, notifications, text, aliases, and other marketing stuff. I feel like it's only been done for Karma Cars and not all the Almash builds. It should be done for everything."
- Rule: one matrix lists every admin setup task for every brand; Claude does each task an API allows and lists only the real button clicks for the owner.
- Done when: the matrix is complete and the click list fits on one page.

### REQ-110 Keep every brand's pages fresh for Google's January 2027 core update (CarmaCars REQ-1279)
- Status: done
- Asked: Dec 21 2026 (owner sent instagram.com/p/DhFwa-djh_A, a carousel on Google's January 2027 core update, with the words "Follow this everywhere"; relayed by the coordinator for the Almash brands)
- Owner: "Follow this everywhere". The post: Google grades (1) is it still true and (2) does it answer the full question. Do not just change the date: Google's helpful content guide asks if dates were changed to seem fresh when the content did not substantially change. Three moves: find old winners (pages that still get clicks but have not been touched in a while), fix what changed, answer the next question, then update the date.
- Rule: build once in the kit, brands configure. A page date is the day its facts really changed (`app.content_touch` trigger: only a change to a named content column moves `content_updated_at`; a hand-edited date is put back). A written page with 3 or more Search Console clicks in 28 days and no content change for 180 days joins the brand's rewrite queue with reason `stale` (kit 0.44.0, `seo/gsc-sync` `STALE`); the writer then writes it again from today's facts and the searches people use, and only that moves its date.
- Proof: Checked Dec 23 2026: content_dates and the stale reason are in all eight databases (kit 0.44 or later). Earlier: packages/kit/src/seo/gsc-sync.ts (STALE, isStale, rewriteCandidates), packages/kit/src/sql/freshness.sql.tmpl, packages/kit/src/sql/gsc.sql.tmpl (kit 0.44.0)
- Test: packages/kit/src/seo/gsc-sync.test.ts (stale winners), packages/kit/src/sql/tests/28_freshness.sql
- Done when: each brand with written pages is on kit 0.44.0 or later, its content table has the trigger, its Search Console begin returns content_dates and its queue allows reason stale.

### REQ-111 A cookie jar guessing game on every Almash brand (CarmaCars REQ-1250)
- Status: done
- Asked: Dec 16 2026 07:04 UTC (owner, held for the usage reset; relayed Dec 21)
- Owner: "Add in a game about guessing how many cookies are in the cookie jar, and add it to all Almash businesses as well."
- Rule: built once in the kit (`games/Jar`, self-styled, three guesses, for show like the coin: the prize is the one the database drew; the same claim and reward rules as the other games). Each brand turns it on by adding `jar` to its game kinds.
- Proof: packages/kit/src/games/Jar.tsx, packages/kit/src/games/play.ts (jarRound, jarVerdict, jarCookies), kit 0.45.0. Live since Dec 21 2026: production deploy and live overflow check passed
- Test: packages/kit/src/games/play.test.ts (cookie jar)
- Done when: every live brand with games is on kit 0.45.0 or later and lists the jar among its games.

### REQ-112 Every CarmaCars change that fits a brand goes to all eight brands (CarmaCars REQ-1177, Dec 22)
- Status: joined
- Joined: REQ-150 (Jan 2 2027): docs/almash-port/carry-over.json is the one list of every CarmaCars change for each business
- Asked: Dec 22 2026 02:54 UTC (owner)
- Owner: "Implement all changes we've done for CarmaCars to all other Almash builds."
- Rule: build once in the kit, each brand configures. Car-only parts are listed as not applicable. Payout and payroll changes (CarmaCars REQ-1275, 1258-1263) wait until live and proven on CarmaCars. TokenRocket and PiggyBank get no Airwallex. AdRunners, BuyBack, TokenRocket and PiggyBank may merge but not go live before the owner domain or server steps.
- Gaps found against CarmaCars train 4z36 (kit 0.45.1): voice input on long text fields (1190), alert cards grouped by person with hot visitor score band and reasons (1247, 1248), game stats by day, 7, 30, 90 days and all time with a chart (1249), one layer stack so pop-ups never cover each other (1178), hub texts wait for Quo credits (1228), call pop-up without Edit and with linked caller (1233), one combined menu for staff with two portals (1240).
- Proof: Dec 26 2026 15:47 UTC: documents to sign live on Ajar (0227), Boook (0235), CleanGuys (0189) and Zillions (0185), supplier parts on the last three; on main for AdRunners, BuyBack and TokenRocket. Gap fixes in ajar 180, boook.ca 171, cleanguys 154, zillions 179, adrunners 141, buyback 110. No real document signed on a live site. Earlier: Dec 26 2026 12:27 UTC: list filters and calm pages merged in all eight: live on Ajar (164), Boook (156), CleanGuys (138), Zillions (168); on the server AdRunners (128); on main PiggyBank 99, BuyBack 102, TokenRocket 125. Kit 0.92.0 (PR 499). Signed-in lists tried on test copies only. Earlier: Dec 26 2026 12:26 UTC: TokenRocket queue on main (c3b85df, 0117 to 0120: lists, documents to sign, greetings off), 1,573 database checks and 160 browser tests. Earlier: Dec 26 2026 11:55 UTC: documents to sign live on Ajar, Boook, CleanGuys, Zillions and AdRunners (0148), on main in BuyBack, TokenRocket PR 121 open; supplier steps and side by side prices live on Boook, CleanGuys and Zillions, AdRunners 0151 on main. Saved pages, voice in long forms and save ticks merged in all eight (TokenRocket PR 119), live on five websites; microphone and saved pages wait for a store build and a real phone. No real document signed on a live site. Earlier: Dec 26 2026 09:00 UTC: every ported change is live on Ajar (0222), Boook (0222), CleanGuys (0184) and Zillions (0172) and on main in AdRunners, BuyBack and PiggyBank. Open: TokenRocket PRs 118 to 121 (waiting for an iPhone build on a Mac) and AdRunners 134. Signed-in Admin pages seen on test copies only, no real payment, microphone and saved pages not tried on a real phone. Proof table: docs/almash-port/carmacars-port-dec22.md. Earlier: Dec 26 2026 05:00 UTC: what the customer owes is on all six brands that need it: live on Zillions (PR 161), Boook (152), CleanGuys (133) and Ajar (157), on the server for AdRunners (125) and TokenRocket (116, run 51897664552) without a public check. Signed-in lists seen on test copies only, no real payment, phone apps not tried on a device. Zillions also live: background uploads, live map now, one app bar (PR 162); agent undo, search pages and unused picture removal merged (PR 163, 0156 to 0158). Earlier: Dec 26 2026 02:00 UTC: docs/almash-port/carmacars-port-dec22.md, section Dec 24 to Dec 26 (almash PR 505). Live: faster live map and many bug report pictures (ajar 159, cleanguys 135, boook.ca 152, zillions 156), claim your page on Ajar and Boook, what the customer owes on Boook and Zillions (boook.ca 152, zillions 161). Merged, not launched: BuyBack, PiggyBank, AdRunners. Open: tokenrocket.ca 117, ajar 157, adrunners 125 and five port items. The signed-in live map is not checked on the live sites. Earlier: Dec 26 2026 00:45 UTC: deposits and the start of a stay or rental (kit 0.80.0, almash PR 469) live in Ajar (PR 155), Boook (146), Zillions (157) and CleanGuys (129), on the server for TokenRocket (112) and AdRunners (121), merged only for BuyBack (96), not applicable to PiggyBank; card holds not tried, no keys. Zillions: Still to pay on Your orders, site and app (PR 158), live. Earlier: Dec 25 2026 23:00 UTC: BuyBack: To do rules, live chat before the agents are on, unreadable ID photos asked for again (buybackprogram.ca PRs 93, 94, 95), merged, not live (domain not registered). Earlier: Dec 25 2026 22:55 UTC: the CarmaCars To do rules are merged on all eight (kit 0.76.0 and 0.79.1, almash PRs 470, 472, 479; brand PRs ajar 149, zillions 155, cleanguys 127, boook.ca 143, buybackprogram.ca 93, adrunners 120, tokenrocket.ca 111, piggybank 90). Live in the hub, Zillions, Ajar, Boook and CleanGuys, with 0 Admin To dos without a reason and 0 listed twice. AdRunners and TokenRocket are on the server without a public domain. BuyBack waits for its domain, PiggyBank for its server, the ID photo check for Ajar and BuyBack releases. One difference: no Almash site approves an ID by itself, a person decides. Zillions release 18 (live map, street map, bug report pictures, 0149) is built, not live. Earlier: Dec 25 2026 19:30 UTC: BuyBack: seen alerts clear, customer emails go before staff notices (buybackprogram.ca PR 91, 0119), merged and not live (domain not registered). Earlier: Dec 25 2026 11:05 UTC: BuyBack on kit 0.70.0 with the live map (0108) and staff desk (0107), not live (domain not registered). Zillions added unfinished forms. Earlier: Dec 25 2026 10:10 UTC: Zillions added unfinished forms, the last gap it found. Earlier: Dec 25 2026: AdRunners live map merged (adrunners docs/changes/0102_live_map.md); CleanGuys live map live. Earlier: Dec 25 2026: the live map of every business in the hub (almash PR 355, kit 0.57.0, live); held December changes in ajar 119, boook.ca 118 and cleanguys 104, merged. Earlier: docs/almash-port/carmacars-port-dec22.md (every item with its state). Kit 0.46.0 dictation, 0.46.1 private links, 0.47.0 and 0.47.1 lead dashboard and grouped alerts, 0.48.0 Lens fixes and component rules; hub 0029 texts, layers and call pop-up. Brand PRs: ajar 99 and 100, boook.ca 103 to 105, zillions 112 to 115, buybackprogram.ca 75 to 78, adrunners 88 to 91, cleanguys 90 to 92, tokenrocket.ca 87 to 89, piggybank 68 to 70. Open: the HELD and WAITS rows of the table.
- Test: each brand's db/tests/99_lead_dashboard.sql and page-field.test.ts, ajar db/tests/99_still_out.sql, boook.ca db/tests/57_still_in.sql, packages/kit/src/lens/recorder.test.ts, packages/kit/src/lint/component-rules.test.ts; buybackprogram.ca db/tests/98_live_map.sql, 99_staff_desk.sql; zillions db/tests/99_unfinished_forms.sql; buybackprogram.ca db/tests/99_zz_alert_seen.sql, src/lib/auth-routes.test.ts; db/tests/00_todo_strict.sql in the kit brands; zillions db/tests/99_zzzzz_live_map.sql; buybackprogram.ca db/tests/99_zz_chat_wait.sql, scripts/smoke.mjs; ajar db/tests/99_zzzzzzzzzzzzzzzzzzz_deposit_start.sql; zillions e2e customer.spec.ts; packages/kit/src/sql/tests/38_live_map.sql and each brand live map and bug report database tests; zillions db/tests/99_role_agents.sql, 99_zzzzzzz_seo_earned.sql, 99_zzzzzzz_unused_files.sql; browser tests at 375 and 1440 for the owed list; each brand database, unit and app tests in its port pull requests; list_sorts database tests; packages/kit/src/native-app and src/dictation tests; list_sorts database test in each brand, density-rules lint, lists browser spec in six brands (GAP: Boook and PiggyBank have smoke checks only)
- Done when: each gap above ships in the kit and every brand it touches is on that kit tag, or is recorded as not applicable with the reason.

### REQ-113 Every open request finished, every brand tested thoroughly, and new ideas built
- Status: in progress
- Asked: Dec 24 2026 20:13 UTC (owner)
- Owner: "Forget every single rule I've told you about conserving usage. Spawn as many agents as you want and get every single task done that I've ever told you to get done. Finish it all ASAP. I want everything completed and urgently." and "Brainstorm as many things that would make any of the builds better, and do very thorough testing on every single build, and then implement it. And do all of the ideas that I've previously noted, implement them all right now."
- Owner (Dec 24 21:20 UTC): "Make sure every single agent is live and working for every single business, and it's properly set up. And make sure every single website and app is all live and working." and "make sure the SEO is done properly for every single business".
- Owner (Dec 25 2026 03:03 UTC): "make sure all of your edits and requests and threads and everything basically I've ever talked about is getting completed to 100% completion ASAP. Use as many agents as you want and have the fastest workflow possible."
- Rule: the usage limits (number of helpers, held work) are lifted. The safety rules stay: money out, deletions, purchases and sign-ins are the owner's. Each brand has one thread that owns its repo; one thread owns the hub, the kit and the shared platform. This list is edited by one thread, from the states the others report.
- Proof: Jan 2 2027: the walk of every brand as each role (run 53263982133) finished for every role but the CleanGuys staff (10 minutes each) and the BuyBack business seller; two real faults found (a BuyBack packing slip link, a CleanGuys Sales link), being fixed; PR 727 gives the long parts more time. Earlier: Dec 26 2026 03:00 UTC: Zillions 58 live pages and all 324 app screens looked at with no fault. Earlier: Dec 26 2026 00:45 UTC: Zillions live map and bug reports with pictures also in the app (PR 156), 58 pages walked with no fault; kit 0.85.1 shows the app live map at once (almash PR 490). Earlier: Dec 25 2026 21:30 UTC: Zillions release 17 live with 58 pages walked and no fault; the kit app parts take the brand look (almash PR 477, kit 0.79.0). Earlier: Dec 25 2026 15:00 UTC: CleanGuys: the Guide me menu stays uncovered while a guide runs (kit 0.71.3), live. Earlier: the 64 requests open on Dec 24 are each handed to one thread.
- Test: GAP (each request and each new idea carries its own test)
- Done when: every request here is done or waits only on an owner step that he has been given, and each brand's website, portals and phone app has been walked as every role with the faults fixed.

### REQ-114 One shared customer login across the brands
- Status: in progress
- Asked: Dec 24 2026 20:14 UTC (owner)
- Owner: "And do all of the ideas that I've previously noted, implement them all right now." (the shared login of REQ-041)
- Rule: the hub issues the sign-in, one kit module reads it, each brand adds a small hook. Not CarmaCars and not PiggyBank. Marketing consent stays per brand.
- Proof: Jan 2 2027 UTC: hub 0060 (live) switches it on for Zillions and CleanGuys, beside Ajar, 0062 (live 07:28 UTC) does it for Boook; the button shows on all four live sign-in pages and each start page leads to the hub; a hub sign-in lasts 24 hours; an admin can stop one person's Almash login for every brand at once and allow it again. Tried with the built hub and the real builds of Zillions, CleanGuys, Ajar and Boook in a browser (hub/scripts/e2e/login-brands.mjs, 37 checks): one code opens all four, a closed or suspended account is refused on each, and a login stopped in the hub is refused on all four. Left: one sign-in on the live sites with a code from a real mailbox. Earlier: Dec 26 2026 01:10 UTC: CleanGuys own client sign-in live and tried with a made-up client (PR 132, 0165, run 51875207831); the shared Almash button there is still off in the hub. Earlier: Dec 25 2026 11:05 UTC: BuyBack sign-in with an Almash account is built (0109), not tried against the real hub. Earlier: Dec 25 2026 10:10 UTC: Ajar sign-in live (0167, db/tests/99_z146_almash_login.sql); one real sign-in by the owner is still owed. Earlier: Dec 25 2026 07:00 UTC: the shared login is on in the hub for Ajar (almash PR 397, hub 0038). Left: one sign-in with the emailed code, typed by the owner, then Zillions and TokenRocket. Earlier: Dec 25 2026: merged in AdRunners (not tried against the live hub), CleanGuys (switches on with the sign-in address) and TokenRocket (PR 96, not live). Earlier: almash PR 343 (hub 0033_customer_login, kit 0.52.0 customer-login); each brand adopts it from docs/kit/customer-login.md
- Test: hub/scripts/e2e/login-brands.mjs, hub/db/tests/60_customer_login_more.sql, hub/db/tests, packages/kit/src/customer-login, hub/scripts/e2e/buttons.mjs; adrunners db/tests/99_login.sql, almash-login.test.ts, login.spec.ts; hub/db/tests/33_customer_login.sql; buybackprogram.ca db/tests/99_account_safety.sql; cleanguys db/tests/41_client_login.sql
- Done when: a test customer signs in once and opens their account on every live hub brand, and a suspended one is refused on all of them.

### REQ-115 White-label plans, free and paid, from one kit module
- Status: in progress
- Asked: Dec 24 2026 20:14 UTC (owner)
- Owner: "And do all of the ideas that I've previously noted, implement them all right now." (the white-label tiers of REQ-041)
- Rule: one kit module with the plans, plus the shared certificate and host router for partner sites. Prices are settings an Admin edits.
- Proof: Dec 25 2026 11:05 UTC: BuyBack staff pages with Free and Pro plans merged (0110), DNS name added (almash PR 427). Earlier: Dec 25 2026: CleanGuys live with Free and Pro (migration 0131); AdRunners staff pages and their paid plan merged, card sale needs the Airwallex keys; TokenRocket PR 96 merged, not live. Earlier: almash PR 343 (kit 0.52.0 plans and personal-page, infra/hosts); each brand adopts it from docs/kit/plans.md
- Test: packages/kit/src/sql/tests/30_plans.sql, 31_personal_page.sql, packages/kit/src/plans/plans.pg.test.ts, infra/hosts/server.test.mjs, infra/tests/white-label.sh; cleanguys db/tests/99_plans.sql; adrunners db/tests/86_staff_pages.sql, staff-pages.spec.ts; buybackprogram.ca db/tests/99_staff_pages.sql
- Done when: a test partner on each plan gets what the plan says on their own host, and an unpaid plan falls back to the free one.

### REQ-116 Hub tested end to end and improved
- Status: in progress
- Asked: Dec 24 2026 20:14 UTC (owner)
- Owner: "Brainstorm as many things that would make any of the builds better, and do very thorough testing on every single build, and then implement it."
- Rule: the hub half of REQ-113: every hub page walked as every role against live businesses, faults fixed, improvements built.
- Proof: Dec 25 2026 19:30 UTC: BuyBack: Admin-only To dos go only to Admins, staff choose the widget list (buybackprogram.ca PR 91, 0116, 0117), merged and not live. Earlier: Dec 25 2026 13:45 UTC: CleanGuys self-healing fix and Admin To dos (0148, 0149) live (cleanguys PR 118, deploy run 51790692927). Earlier: Dec 25 2026 12:30 UTC: for Zillions the self-healing limits are written (migration 0135), live with its next release. Earlier: almash PR 343 (faults fixed and improvements built) and PR 340 (staff sign-in for five brands)
- Test: hub/scripts/e2e/crawl.mjs, buttons.mjs, access.mjs, modes.mjs and the hub database and unit suites; cleanguys db/tests/99_self_heal_known_fix.sql, db/tests/11_leads_door.sql; buybackprogram.ca db/tests/99_staff_desk.sql
- Done when: the list of pages walked and improvements shipped is in docs, each with its test.

### REQ-117 Phone app style check in the kit (the Almash half of CarmaCars REQ-328)
- Status: in progress
- Asked: Dec 24 2026 20:14 UTC (owner)
- Owner: "do very thorough testing on every single build"
- Rule: one check in the kit that every brand app runs in CI.
- Proof: Jan 2 2027: in the CI of AdRunners, BuyBack, CleanGuys, TokenRocket and Zillions. Missing in Ajar (12 findings), Boook (151) and PiggyBank (164). Earlier: Dec 25 2026 11:05 UTC: the check runs in the BuyBack CI too. Earlier: Dec 25 2026: the check runs in the CI of AdRunners, CleanGuys and TokenRocket (PR 96). Earlier: almash PR 343 (kit 0.52.0 native-style-check); findings per brand in docs/almash-port/native-style-dec24.md; brands add it to their CI
- Test: packages/kit native-style-check tests
- Done when: the check runs in the CI of every brand with an app and fails on a seeded fault.

### REQ-118 Every nearby rental business on ajar.rent
- Status: in progress
- Asked: Dec 24 2026 20:30 UTC (owner)
- Owner: "The stuff for ajar.rent of you scraping every single nearby rental business and onboarding an inventory to our website and then sending over their account invitation to them and letting them know every time they get a booking. But then every time they don't claim a booking, when it comes in, it gets moved on to the next rental company, should be implemented right now"
- Owner (Dec 24 21:43 UTC): "a big emphasis on doing the ajar.rent stuff on every single rental company nearby, and implementing all of their inventory onto the website directly, and then sending them an account link to invite them to make an account." and "I want you to have extremely high goals as to how many you're doing for all of this."
- Owner (Dec 24 21:44 UTC): "Ajar.rent can do every category of rentals, including event rentals, tool rentals, everything."
- Rule: only sources we may lawfully store and use. Invitations and booking notices follow CASL and CAN-SPAM, from a warmed sending subdomain, with who we are, a mailing address and one-click unsubscribe. Nothing is sent before that check is recorded. Vehicles come only from CarmaCars or from owners who post them.
- Proof: Jan 2 2027: a request that a business does not take moves on to the next one (ajar db/migrations/0142_pass_on_leads.sql, live). Open: every nearby business sourced and invited; no invitation goes out before the owner sees one.
- Test: GAP
- Done when: every nearby rental business we can lawfully source is on ajar.rent with its inventory, has been invited to claim its account, is told of each booking request, and an unclaimed request moves on to the next business.

### REQ-119 Small stays, boats, jet skis and chauffeurs on boook.ca
- Status: in progress
- Asked: Dec 24 2026 21:43 UTC (owner)
- Owner: "you can do the same thing with any of the local short-term rental Airbnbs and properties, and like small local motels / resorts / hotels that are very small or boutique, and putting them onto book.ca. And then setting them an account link. And feel free to do the same thing for boat and jet ski companies as well as black truck rental companies or chauffeur companies."
- Owner (Dec 24 21:44 UTC): "Book.ca can only do boat, jet ski, vehicles, chauffeur, and small stays." and "for Ajar and Book, make sure that the only vehicles you put are the CarmaCars ones."
- Owner (Dec 24 21:47 UTC): "allow people to post cards onto a book and a jar directly, and then the stuff added there goes to karma cards or to a book through there, and do the same thing for jet skis, vehicles, chauffeur, boats, and small cities as well. So don't force people to go through the respective business, just allow it to be connected." (dictated: cards = cars, a book = Boook, a jar = Ajar, small cities = small stays)
- Owner (Dec 25 00:55 UTC, choice on a card, "Start emailing local businesses the link to claim their Boook page?"): "Yes, 200 a day". It is the ceiling: 25 a day at first, doubling every 5 days. Nothing goes out before our mailing address is in place.
- Owner (Dec 25 01:17 UTC): gave the mailing address to use for these businesses. It is a setting in each site (server jobs `seal-key`, `mail-address`), never in a repository.
- Owner (Dec 25 02:58 UTC): "Boook and ajar need pricing, calendar, info about the person, photos, details, everything. Make it more complete and build it more like CarmaCars"
- Owner (Dec 25 03:00 UTC): "I think you can have way more businesses on a jar and way more stuff on book." Reading: marinas, paddle and tour companies and doubtful map entries come in when their own website proves that they rent; each page shows the facts its own site states (check-in, season, shortest stay, size, since when). Photos are never copied: a business adds its own when it takes the page over.
- Rule: the same sourcing and sending rule as REQ-118; one shared import, claim and invitation build in the kit. Small only: hotel groups, known big resorts, city hotels that do not call themselves an inn, a guest house or something else small, and names that are only an address are held, not shown.
- Proof: Dec 26 2026 09:05 UTC: businesses that may be invited went from 477 to 572 in Ontario on Boook (1,204 to 1,484 in Canada) and from 430 to 516 on Ajar (almash PR 518). No invitation has been sent. Earlier: Dec 25 2026 07:00 UTC: websites shared by several businesses are read one page each, and facts read before from such a portal are cleared (Boook PR 126, open). Earlier: kit supply module (almash PR 341, 342); Boook PR 115 (pages, requests, claim, posting, phone app); server jobs `supply-gta`, `supply-on`, `supply-ca`, `supply-sites`, `supply-counts` and the weekly almash-supply.timer (infra/jobs/boook/scripts/supply). A test import of all Canada on a copy: 24,593 found, about 15,000 to list. Live since Dec 25 2026 00:21 UTC, all Canada from 00:55 UTC. At 02:41 UTC, after all 11,086 waiting business sites were read: 14,379 live (stays 13,371, boats 698, chauffeurs 299, jet skis 53), 5,537 with a published email. The fix of the photo cleanup job is Boook PR 123, not live yet. Boook PR 119 (migrations 0129, 0130) live Dec 25 01:45 UTC: honest wording when a business cannot be reached yet, invitation build-up and stops. Invitations are paused since Dec 25 02:25 UTC and none was ever sent: Boook had no LINK_SIGNING_KEY, so the job stopped quietly. The key is made (almash PR 379) and Boook reads it at its next deploy; the mail service accepted a test message to our own mailbox
- Test: Boook db/tests/58_supply.sql and its smoke run; packages/kit/src/supply/supply.test.ts; infra/tests/supply-refresh.test.sh
- Done when: small stays, boat, jet ski and chauffeur businesses across Canada (Ontario first) are on boook.ca with what they offer; each with a published email has been invited to claim its account, with an unsubscribe link; cars come only from CarmaCars or from owners who post them; owners can post directly on Boook or Ajar and it shows on the other sites, with no double booking.

### REQ-120 iPhone features in every business app
- Status: in progress
- Asked: Dec 24 2026 21:43 UTC (owner)
- Owner: "make sure the app builds for each of the businesses is thoroughly done, including the widgets, the lock screen widget as well, the notifications, the dynamic island, and any other iPhone touches."
- Proof: Jan 2 2027 10:20 UTC: all 8 apps looked at on iPhone, iPad and iPhone Duo: pages, typing, chat with its answer, photo stored, signature, folding with the words kept, no signal. The Duo closing fault is fixed and proven (BuyBack run 53233055591). A film of all 8 apps was given to the owner. Kit 0.127.1: the chat asks before words reach an AI service (App Store rule 5.1.2(i)), in the 7 apps with a live chat; not seen on the Simulator yet. Left: BuyBack's newest pages looked at again after their fixes. Waits for: a real push to a real phone, which needs the accounts. Earlier: Jan 1 2027 20:25 UTC: looked at on the Simulator: PiggyBank, AdRunners, Zillions and TokenRocket pages on iPhone, iPad and Duo, Ajar, BuyBack and CleanGuys on iPhone, iPad and Duo pages, Boook iPhone complete. Shared faults fixed in kit 0.121.3 to 0.121.21. Not proven: the Duo crash on a second opening (0.121.16). Open: some Duo photo uploads, PiggyBank chat and upload, TokenRocket Duo chat, visitor map in two apps, the films. No store build: the Apple and Google accounts do not exist. Earlier: Jan 1 2027 18:11 UTC: CleanGuys part done: iPhone, iPad and open iPhone Duo used with real taps in the Simulator (photo upload stored, typing and chat, no signal, light and dark, no fault; runs 52029059031, 53105661453, 53151765946). Earlier: Dec 27 2026 07:08 UTC: looked at by eye. Good: Zillions iPhone (upload proven), AdRunners iPhone, iPad and Duo (upload proven in two halves), CleanGuys iPhone and most Duo, Boook iPad, Ajar iPhone typing, PiggyBank iPhone and widgets, TokenRocket widgets except the icon menu. Open: the other iPad and Duo sets, typing and uploads in several apps, BuyBack runs waiting for a Mac. Kit 0.112.1 and 0.115.2 released, not in every brand yet. No store upload: the Apple and Google accounts do not exist. Earlier: Dec 26 2026 17:35 UTC: text boxes lift above the keyboard (kit 0.99.13), tall sheets stay under the clock (0.99.14, not seen on a Simulator), small widget title whole (0.109.2). Open: no real photo upload proven in any app, keyboard typing in four brands, four Ajar iPad pages, a possible CleanGuys photo picker crash, iPad and Duo sets that need a Mac. No store build before these are seen. Earlier: Dec 26 2026 11:31 UTC: the typed box stands above the iPhone keyboard (kit 0.99.13, almash PR 543). Pictures good: Ajar iPhone and iPad, AdRunners iPhone, iPad and Duo, Zillions Duo (one fix running), Boook and TokenRocket widgets. Open: Ajar Duo, CleanGuys, BuyBack, PiggyBank, the rest of Boook, Zillions and TokenRocket, app videos, a card started by a real push (needs the Apple account). Earlier: Dec 26 2026 09:00 UTC: the iPhone list page that did not open is fixed by kit 0.95.1 on main in all eight brands (Zillions Simulator build opened 166 pages with no error); it reaches phones with the next store builds. Earlier: Dec 26 2026 03:00 UTC: Zillions iPad, iPhone and closed Duo looked at; opened, turned and folded Duo and widget pictures wait for a Mac. Earlier: Dec 26 2026 02:00 UTC: the app bar is merged for Ajar, Boook, CleanGuys, BuyBack, PiggyBank and AdRunners and arrives with the next app build; not seen on a real phone. Earlier: Dec 26 2026 01:40 UTC: CleanGuys widget late mark seen right in three sizes in the Simulator (run 51846289401), only the store release left there. Zillions: an alarm when phone alerts are refused (PR 158); Duo opened, turned and folded and the widgets still to be pictured. Earlier: Dec 25 2026 23:00 UTC: BuyBack walked in the Simulator as every role on iPhone (303 pictures), iPad (303) and iPhone Duo in light, dark and large text, no crash, faults fixed (PRs 91, 94, 95), not live. A real iPhone, real push and widgets on a phone are not tested. Earlier: Dec 25 2026 21:30 UTC: Zillions: iPad, iPhone and the closed iPhone Duo looked at; the opened, turned and folded Duo waits for a Mac. Earlier: Dec 25 2026 19:30 UTC: BuyBack iPad (301 pictures) and iPhone Duo looked at, faults fixed (PR 91, 0121), not live; iPhone walk (run 51819264001) and second iPad walk (run 51819266062) running, no real phone tried. CleanGuys folded Duo visitor screens looked at with no faults (run 51788542430); only the pictures of the new widget marks are open (run 51809828555). Earlier: Dec 25 2026 15:00 UTC: CleanGuys widget marks and choices live on the server (PRs 119 and 120, deploy run 51799782820, kit 0.71.4). In the kit: photos and the new widget look (0.70.0), pages under the home bar (0.70.2), Edit Widget choices, a mark for what is late and a store build check (0.71.0, almash PR 439). Simulator pictures looked at: CleanGuys iPhone, iPad and iPhone Duo, TokenRocket iPhone and iPad, Ajar iPhone, Boook iPhone. Waiting for Mac runs: the new widget look, 0.71.0, the folded Duo visitor screens, BuyBack, AdRunners, Zillions iPhone and Duo, PiggyBank. Earlier: Dec 25 2026 12:30 UTC: Zillions: 209 iPad pictures looked at; iPhone and iPhone Duo wait for a Mac. Earlier: Dec 25 2026 11:05 UTC: CleanGuys second iPhone and iPad recording looked at with no faults, widgets live (PRs 115, 116); BuyBack widgets and Lock Screen card merged (0112), pictures not looked at. Waiting for Mac runs and the store accounts. Earlier: Dec 25 2026 10:10 UTC: shared widgets, Lock Screen card, Dynamic Island, quick actions, alert taps and the notification map (almash PR 407, kit 0.66.0), seen on the iPhone Simulator. Site side live on Ajar (0168), Boook (0174) and Zillions (kit 0.70.0); Android walked for Zillions. Open: each app on the kit, signed-in Simulator looks, iPad, Duo and widget pictures, and a store build (needs the Almash Apple account). Earlier: Dec 25 2026 07:00 UTC: CleanGuys: iPhone (116), iPad (127) and Duo (194) pictures looked at one by one, faults fixed and live (runs 51714777780, 51722050240; second runs after the fixes wait for a Mac). AdRunners: 19 public and 28 signed-in screens on the three Simulators (PR 106). TokenRocket signed-in tour is PR 101. Earlier: Dec 25 2026: phone layouts for iPhone, iPad and Duo built in CleanGuys and checked in a browser build in AdRunners; Simulator pictures wait for a Mac machine (cleanguys runs 51714777780 and 51714780094). Widgets and Live Activities open.
- Test: cleanguys apps/cleanguys-native/scripts/sim; adrunners apps/adrunners-native/scripts/saved-site.mjs; widgets and Live Activities GAP; packages/kit/src/glance, src/sql/tests/38_glance.sql, ajar db/tests/99_zzzzzzzzzz_glance.sql, boook.ca db/tests/72_glance.sql, zillions db/tests/99_glance.sql; buybackprogram.ca db/tests/99_glance.sql; packages/kit/src/glance/model.test.ts, layouts.test.ts, src/native-app/glance-sync.test.ts; cleanguys src/features/mobile/glance-view.test.ts; buybackprogram.ca db/tests/50_data_checks.sql, seller-shape.test.ts; each app src/bar-map.test.ts; packages/kit/src/native-app/bar-map.test.ts; cleanguys apps/cleanguys-native/scripts/sim (workflow simulator-look); unit tests in packages/kit/src/native-app for each shared fault
- Done when: each brand app has home and Lock Screen widgets, Live Activities with the Dynamic Island where the brand has something in progress to follow, and every event mapped per role to what it sends, where it shows and what a tap opens, with tests. Store release waits on the Almash Apple and Google accounts.

### REQ-121 New cars and listings pass between CarmaCars, Boook and Ajar by themselves
- Status: in progress
- Asked: Dec 25 2026 00:45 UTC (owner)
- Owner: "Make sure all future cars are automatically being added via and api or something and that works for between boook and ajar too"
- Rule: a car added, changed, priced or taken down on CarmaCars reaches Boook and Ajar with no hand work; listings pass between Boook and Ajar the same way through /api/public/supply; no car or listing shows twice; a feed that stops or a list that drifts from its source raises an alert.
- Proof: Boook reads the public fleet API live (src/server/fleet.ts) and Ajar's feed every 30 minutes (job supply-ajar); Ajar reads Boook's feed every 30 minutes. Boook PR 119, live Dec 25 2026 01:45 UTC: job fleet-watch raises an alert when the car list stops; a change in the feed is on the page within 31 seconds. CarmaCars keeps its feed 5 minutes until its REQ-1366 is live, then 1 minute. Open: the same watch and measured time on Ajar, and cars posted on Boook or Ajar reaching CarmaCars (CarmaCars REQ-1366, waiting for its release)
- Test: Boook smoke run (car feed: new car, changed price, removed car); Ajar GAP
- Done when: the refresh time is measured on both sites, a stopped or drifting feed raises an alert on both, and a test proves that a new car, a changed price and a removed car reach the page.

### REQ-122 Full listing pages on Boook and Ajar
- Status: in progress
- Asked: Dec 25 2026 (owner)
- Owner (Dec 25 2026): "Boook and ajar need pricing, calendar, info about the person, photos, details, everything. Make it more complete and build it more like CarmaCars"
- Proof: Jan 2 2027 10:20 UTC: the phone apps show photos, all prices, details, who you rent from and the calendar; Ajar's date picker now marks the days that are taken, as on the site (ajar PR 252, on main). Left: the release of that change. Earlier: Dec 25 2026 10:10 UTC: live on ajar.rent (0159) and boook.ca (PR 125). The phone app side waits for the next store build. Earlier: Dec 25 2026 07:00 UTC: Ajar live (PR 126, 0159): gallery, all prices, six-month calendar, who rents it out, what is included, area map, questions. Boook built in PR 125, not live.
- Test: ajar db/tests/99_zzzzzzzz_complete_listings.sql; boook.ca database suite and smoke run of PR 125
- Done when: every listing shows price, live calendar, who you rent from, photos and details, or says plainly what we don't have, on site and app.

### REQ-123 Unfinished forms become leads on Boook and Ajar
- Status: in progress
- Asked: Dec 25 2026 (owner)
- Owner (Dec 25 2026): "And the unfinished form stuff should be exactly like karma cars as well, right? They turn into a lead and they get added into that whole system of what a lead is, how to get contacted, stuff like that. And the same thing with photos. When the photos get looked at, it should, ask you what your phone number is. And any other features that you think should exist there should, exist as well."
- Proof: Dec 25 2026 10:10 UTC: live on ajar.rent (0160), boook.ca (PR 127, 0171; the staff lead row is still to be seen) and Zillions (0127, tried live). Earlier: Dec 25 2026 07:00 UTC: Ajar live (PR 126, 0160; kit 0.63.0, almash PR 402). Boook waits for its next release.
- Test: ajar tests/browser/leads.spec.ts, boook.ca db/tests/70_leads_unsent.sql, zillions db/tests/99_unfinished_forms.sql, tests/e2e/unfinished-forms.spec.ts
- Done when: a form left unfinished with a contact makes a lead with the CarmaCars follow-up, and opening the photos asks for a phone number.

### REQ-124 Many more businesses on Ajar and Boook
- Status: done
- Asked: Dec 25 2026 (owner)
- Owner (Dec 25 2026): "And I think you can have way more businesses on a jar and way more stuff on book."
- Proof: Dec 26 2026 04:06 UTC: every listed website on both sites is read. Ajar 132,315 items live from 3,574 shops (63,564 items and 2,649 shops on Dec 25). Boook 16,139 businesses listed (14,379 before the closed ones were removed, 13,690 after). Server job runs 51873901220 and 51873865912. Earlier: Dec 25 2026 15:30 UTC: Boook half done: 16,297 businesses listed against 13,690 that morning and 14,379 before, 2,636 new from the Quebec official tourism registry (boook.ca 0178, 0180, 0184). Ajar half still being read, 117,226 items live. Earlier: Dec 25 2026 11:05 UTC: Boook listed 13,728 businesses against 14,379 before, because about 3,300 closed or moved ones were removed; 1,364 have a price. So Boook is not yet higher than on Dec 25. Ajar lists 3,061 rental shops against 2,649, with 24,393 found and 63,564 items live (server jobs 51746667997, 51753950572, 51757231748). Earlier: Dec 25 2026 07:00 UTC: more rental shops from every province are in Ajar PR 125 (open). Earlier: Dec 25 2026: kit 0.59.1; Boook PR 124 merged (migration 0132), 10,191 found but held back and 7% of the live ones with a price before it. The new counts follow. Earlier: before, 14,379 live on Boook; almash PRs 382 and 384, Boook PR 124
- Test: ajar scripts/sourcing/items.test.ts; boook.ca db/tests/58_supply.sql, 73_supply_registry.sql
- Done when: both sites show clearly more real businesses than on Dec 25 2026, with counts.

### REQ-125 Boook: one list with filters
- Status: done
- Asked: Dec 25 2026 (owner)
- Owner (Dec 25 2026): "The book stuff is just laid out really weirdly. It shows cars as one section, and then it shows vehicles or like boats and jet skis and stays all as one other section, all grouped together. It's just not the right workflow. You should have everything together, all under one section, with filters allowing you to filter out by what you would like to book exactly. Like by category, and then by like location, or like by like condo or house, like stuff like that, like just, you know, accurate filters. And maybe like by bedroom, or by like just as many relevant filters as you can think of."
- Proof: Dec 25 2026 10:10 UTC: boook.ca /book shows one list of 13,994 with filters, on phone and desktop, since 07:15 UTC (PR 125). Earlier: Dec 25 2026 07:00 UTC: kit 0.61.0 and 0.62.0 browse; Boook PR 125 open, not live.
- Test: boook.ca database suite and smoke run of PR 125
- Done when: cars, boats, jet skis, stays and chauffeurs are in one list, with filters for category, place, home type, bedrooms and more.

### REQ-126 Ajar: categories and filters
- Status: done
- Asked: Dec 25 2026 (owner)
- Owner (Dec 25 2026): "A jar also definitely needs filters and categories and stuff like that."
- Proof: Dec 25 2026 10:10 UTC: ajar.rent has one feed with filters (0155, 0161). Earlier: Dec 25 2026 07:00 UTC: live on ajar.rent, database 0163 (PRs 126 to 128, 0161): kind, days, price, distance, condition, rating and what fits each category, with counts, website and app. Open: the Ajar thread confirms every list by eye.
- Test: ajar src/features/feed/feed.test.ts, browser tests of PRs 126 to 128
- Done when: every Ajar list has them.

### REQ-127 Staff read What's new to the end, never redo the academy, and every change reaches guides, academy and decks
- Status: in progress
- Asked: Dec 24 2026 and Dec 25 2026 (owner)
- Owner (Dec 24 2026): "make sure that when you're updating the Academy, you're not forcing people to redo it... staff have to scroll through the what's new in order to move forward so they can see the changes that have been made."
- Owner (Dec 25 2026): "make sure all these changes that you're making are reflecting each business's guide and academy and stuff like that. And investor decks."
- Owner (Dec 25 2026 04:39Z): "when you're done all of these changes, make sure that you are doing the Academy and Guide and Investor Deck changes as well."
- Rule: in every business, the What's new pop-up cannot be closed before its end was reached and shows every unseen note; an academy section keeps its slug, so a pass is kept; a change to the screens ships with its guide, What's new note, release note (the investor deck reads it) and corrected academy text, or a line that says why not.
- Proof: Dec 25 2026 11:05 UTC: BuyBack has learn:check in CI and the guides (0114), live check waits for its domain. Earlier: Dec 25 2026 07:00 UTC: CleanGuys live (PRs 108, 110, 111), TokenRocket on the server (PR 100), Ajar live (0163), AdRunners merged. Earlier: Dec 25 2026: AdRunners (PR 105) and CleanGuys (PR 110) merged kit 0.60.1. Earlier: kit 0.60.0 (packages/kit/src/whatsnew, packages/kit/src/learn/release.ts, docs/changes/kit-0.60.0.md). Open: each brand takes the kit version
- Test: packages/kit/src/whatsnew/whatsnew.test.ts, packages/kit/src/learn/release.test.ts; adrunners staff.spec.ts; npm run learn:check in the CI of cleanguys and adrunners
- Done when: every brand runs kit 0.60.0 or later, its CI runs `learn:check`, and its staff pop-up needs the scroll on the live site.

### REQ-128 Every code base is about half its size, with nothing lost
- Status: in progress
- Asked: Dec 25 2026 (owner)
- Owner (Dec 25 2026): "figure out how to reduce all of the code bases by about 50%."
- Rule: lines are counted before and after with one script over the tracked text files, lock files left out; no page, feature or mandatory test is lost. One copy of a thing: a document lives in the repo it is about, code that two brands need lives in the kit, and what is not built stays in git history only. Continues REQ-078.
- Proof: Dec 25 2026: lines before and after: almash 125,137 to 110,163, zillions 100,262 to 92,572, cleanguys 82,849 to 81,028. About half is not reachable in the brands without dropping features; the owner has the numbers. Earlier: docs/handoff (the eight business packs live in their own repos only); Zillions `legacy/` and the CleanGuys patches for its old site removed. Measured: folding the migrations of a brand into one baseline saves nothing (Zillions: 22,364 lines become 22,806), so it is not done.
- Test: GAP (a count, reported to the owner)
- Done when: the count of every repo is reported before and after, and each repo's checks pass on what is left.

### REQ-129 Real pictures from each business's own website on Ajar and Boook
- Status: done
- Asked: Dec 25 2026 04:50 UTC (owner)
- Owner: "So what's the real pictures whenever they're available on that respective website and do that for a jar and for book, and make sure that the sorting of the feed and the sample photos is applicable to both as well."
- Rule: read as "show the real pictures". An item shows, in this order, the business's own upload, one picture from its own website with a credit and a link, a labelled example photo, a drawing. No picture comes from a marketplace or from a site that forbids it, and a business can have its picture removed with one click. Feed sorting and example photos are one kit module used by both sites. Replaces the earlier rule that photos are not copied (REQ-119).
- Proof: Dec 26 2026 16:18 UTC: one feed order from the kit (0.106.0, almash PR 574) live on both sites (ajar PR 189, 0233; boook.ca PR 178, 0236), same four sort choices, website pictures with credit, link and removal, labelled examples elsewhere. Earlier: Dec 26 2026 14:45 UTC: every one of the 149 kinds of item on Ajar has a real, freely licensed example photo (195 in all, credited on /photo-credits; ajar PRs 168, 172, 179, 185, live). Ten searches checked live with no broken picture. Earlier: Dec 26 2026 09:05 UTC: 36 more kinds of item on Ajar have a real example photo, live with credits on /photo-credits (ajar PRs 168 and 172). About two thirds of the kinds still show a labelled drawing, because the photo source limits downloads; more are being added. Earlier: Dec 26 2026 04:06 UTC: reading finished on both. Ajar about 36,000 items show the shop own photos; Boook 7,294 businesses with 114,402 own photos. Ajar checked live at 04:12 UTC on 10 lists: shop photo first, then a labelled example, but only 13 kinds have a real example photo and the rest show a labelled drawing. Open: example photos for the other kinds, being added. Earlier: Dec 25 2026 15:30 UTC: Boook half done and live: every listed website read, 7,180 of 16,297 businesses show their own photos (112,748), the rest a labelled example. Ajar half live and still filling: Ontario read, 7,362 websites elsewhere left. Earlier: Dec 25 2026 11:05 UTC: live on both sites, reading continues: Ajar about 21,700 items with real photos, Boook 1,998 businesses with 30,963 photos (Ajar PRs 125 and 131, Boook PR 126). Earlier: Dec 25 2026 10:10 UTC: website photos are live on ajar.rent (0164) and the code on boook.ca (0170); 1,998 Boook businesses show real photos so far and reading continues. The example photo library still shows drawings. Earlier: Dec 25 2026 07:00 UTC: kit reader of a business website, credited (almash PR 398). Only addresses are kept, each photo loads from the business, one click removes it. Boook PR 126 (0170) and Ajar PR 125 (0164) open, not live.
- Test: ajar db/tests/99_zzzzzzzz_site_photos.sql, boook.ca db/tests/58_supply.sql; ajar scripts/sourcing/photos.test.ts, boook.ca db/tests/73_supply_registry.sql; ajar src/features/examples/match.test.ts; packages/kit/src/sql/tests/59_feed_order.sql, ajar src/features/feed/feed.test.ts, boook.ca src/lib/browse.test.ts
- Done when: both live sites show website pictures where a business has them, with credit, link and removal, the same feed sorting, and labelled example photos elsewhere.

### REQ-130 One mailing address for every Almash build
- Status: in progress
- Asked: Dec 25 2026 10:09 UTC (owner)
- Owner: "yes, all of the Almash builds can use the Queensway address."
- Rule: every Almash build that needs a mailing address (for example the footer of marketing emails) uses the Queensway address the owner gave for the invitations. It lives in settings or environment values, never in a repository. It does not turn any marketing email on. PiggyBank is left out: it is standalone and must not be linked to the other brands.
- Proof: Dec 25 2026 12:30 UTC: the Zillions address is set on the server. Earlier: Dec 25 2026 11:26 UTC: AdRunners address live and set (release run 51773171747, 0118, server job 51777457519); no marketing email there. Open: confirm Zillions is set. Earlier: Dec 25 2026 11:05 UTC: address set and live on almash.ca (footer and privacy page), CleanGuys (server job 51772979946, offer emails stay off, PR 117) and TokenRocket (job 51770819947). AdRunners shows it from its own setting (PR 109) and the server job was added (almash PR 428); Zillions job added (PR 429). BuyBack keeps it empty until its go-live step. Ajar and Boook had it for invitations. No marketing email started.
- Test: cleanguys db/tests/12_notifications.sql; adrunners tests/unit/emails.test.ts; tokenrocket.ca emails/emails.test.ts
- Done when: each brand that sends marketing email shows the address from its settings, with no address in code.

### REQ-131 Design tips from a reel: email typo hint, recent searches, messages showing at once
- Status: in progress
- Asked: Dec 25 2026 20:18 UTC (owner)
- Owner: sent the link of a design tips reel, with no other words (instagram.com/reel/DhUZ49IRRj7).
- Rule: the tips of the reel not already covered are applied. Three are new: a hint for a mistyped email address when the person leaves the field, recent picks in the header search, and a sent message showing at once. Built once in the kit; each brand that has the screen only turns it on. The CarmaCars half has its own number there.
- Proof: Dec 25 2026 21:20 UTC: in the kit, almash PR 476, tag kit-v0.77.0 (packages/kit/src/forms/email-hint.ts, docs/changes/kit-0.77.0.md). Brands get it at their next release.
- Test: packages/kit/src/search/search.test.ts, packages/kit/src/forms/apple-relay.test.ts
- Done when: the three are in the kit, every brand with such a screen is on that kit tag and live, each with a test.

### REQ-132 A greeting on every holiday, in every business, with a small discount and points
- Status: in progress
- Asked: Dec 25 2026 22:19 UTC (owner)
- Owner: "Send an email blast on every holiday that says Merry Christmas or Happy New Year, stuff like that, and offers them a small discount, as well as points on their profile." Then: "Implement that across all businesses and for all holidays."
- Rule: on the day of each holiday every customer who agreed to marketing email of that business gets one greeting, in the business's own name and look, with one small capped code and points where the business has them. Once a person and holiday, never late, never to someone who unsubscribed or texted STOP to the shared line. Days of remembrance have the words only. An Admin changes the words, the gift and the days. A business that is not live, or has no mailing address or marketing switched off, has it ready and off. Built once in the kit.
- Proof: Jan 2 2027 09:40 UTC, server job greeting-check: switched on in Ajar, Boook, CleanGuys, Zillions and TokenRocket, next on 2027-02-06, and nobody with consent to greet yet in any of them, so no greeting has gone out. Earlier: switched on in the code Dec 26 2026 (ajar 208 live, boook.ca 194, buybackprogram.ca 116, tokenrocket.ca 145, adrunners 155, cleanguys 172, zillions 199); the server job greeting-check says per business if the next one goes out. packages/kit/src/sql/holiday-greetings.sql.tmpl, packages/kit/src/greetings (kit 0.85.0); packages/kit/src/sql/text-stop.sql.tmpl (kit 0.95.0), hub/db/migrations/0042_text_stops.sql
- Test: packages/kit/src/sql/tests/52_holiday_greetings.sql, packages/kit/src/sql/tests/54_text_stop.sql, packages/kit/src/greetings/greetings.test.ts, hub/db/tests/40_text_stops.sql
- Done when: each live business sent its first greeting on a holiday and its Admin page shows how many people it reached; the others have it ready with the switch off.

### REQ-133 Every build checked, tried, reviewed and fixed before it is called done
- Status: done
- Asked: Dec 26 2026 00:26 UTC (owner)
- Owner: "No, I think it's a good idea for everything that you're building, not just videos and images and stuff."
- Rule: every build is checked against the request or real examples, tried as a user would, given one fresh review, and fixed before it is called done.
- Proof: Jan 2 2027: "Check every build before it is done (REQ-133)" is in CLAUDE.md on main of all nine repos, read again today. Earlier: Dec 26 2026 00:30 UTC: in CLAUDE.md on main of all nine Almash repos (almash 492, cleanguys 134, ajar 158, boook.ca 150, piggybank 94, buybackprogram.ca 98, adrunners 124, tokenrocket.ca 115, zillions 160). CarmaCars: its REQ-1411, carmacars PR 60, waiting for a release train.
- Test: none, documentation only
- Done when: the rule is written in the instructions of every build repo, CarmaCars included.

### REQ-134 Every page is offered to Google, in every business
- Status: in progress
- Asked: Dec 26 2026 02:44 UTC (owner)
- Owner: "Make sure Karma Cards is offering every single page, then use the same rules for the other Almash builds."
- Rule: every page that answers at its own address says index and is in one sitemap file. Thin, small, empty, far away and coming soon pages are in, and coming soon is said honestly on the page. Out: synonym and removed addresses (one permanent redirect), private and signed-in pages, sample listings, unfinished translations, tools, and places a business may not serve by law. A sitemap file holds at most 50,000 addresses, an index at most 50,000 files, and robots.txt names every index. A big file is worked out from its number and a stored list, with no database read of its own, and at most two are made at once. The cap of 5 billion pages a business stays. This replaces "only strong pages" (Dec 14).
- Proof: Dec 26 2026 12:26 UTC: live and checked on Boook, CleanGuys, Ajar and Zillions; AdRunners on its server (0149); on main BuyBack 0146, PiggyBank 0117, TokenRocket 0116. Earlier: Dec 26 2026 10:22 UTC: live, random pages checked, no fault: Boook (7,544 sitemap files), CleanGuys (13,990), Ajar (73,089), Zillions (15,575). AdRunners on the server without a public address (405), PiggyBank and BuyBack merged with sites not open. Open: BuyBack PR 108 and TokenRocket PR 119 as of that report. Google Search Console not checked. Earlier: Dec 26 2026 07:45 UTC: live with random pages checked and no fault on Boook (7,544 sitemap files) and CleanGuys (13,990). Zillions, Ajar, BuyBack and PiggyBank merged, releases or small fixes pending; TokenRocket and AdRunners checks running. Earlier: none yet
- Test: GAP; packages/kit/bin/sitemap-check.mjs and each brand smoke run
- Done when: on each live business, random addresses drawn from every kind of sitemap file answer 200, say index and name themselves as canonical, and no page is held back for being thin, empty or coming soon.

### REQ-135 Every process on every site and app done by hand, start to finish, and made easy
- Status: in progress
- Asked: Dec 26 2026 05:55 UTC (owner)
- Owner: "I need you to simulate every single button press that's ever possible across any of the views and whatever across the website and app for every single one of the builds to make sure that none of the processes are weird or broken or whatever. And also like make sure that you're simulating all the scrolls and like signing, like literally every single part of every single build, and then fixing all of the bugs that you come across, making everything smoother. And if you come across any stupid processes, make those smoother and easier as well."
- Rule: whole processes, not single buttons: a finger that scrolls the long pages, signs with several strokes, types with the keyboard open, uploads, and goes back halfway, for every role, on test copies with made-up people. Every step that repeats, confuses or is not needed is shortened. One list holds what was done, what broke, what is fixed and what could not be tested. The CarmaCars half has its own number there.
- Proof: Jan 1 2027 18:11 UTC: CleanGuys app signature drawn, signed and held by the server on iPhone, iPad and iPhone Duo (same runs). Earlier: Dec 26 2026 22:37 UTC: BuyBack part on main, not live (domain not registered): buybackprogram.ca PR 113 (85ae0a8, 0148 to 0151), list in almash-port/dec26/list-buyback.md. Not proven: a real phone, push or mailbox. Earlier: Dec 26 2026 13:52 UTC: BuyBack part built and tested in buybackprogram.ca PR 112 (0148, 0149), not merged, not live (domain not registered); list in the project folder almash-port/dec26/list-buyback.md. Earlier: Dec 26 2026 12:18 UTC, found by the button press work: safe discounts live on Ajar (0224) and Boook (0226), merged in Zillions, CleanGuys and AdRunners (PR 139), TokenRocket still to come.
- Test: packages/kit/src/native-app/hold-page.test.ts; buybackprogram.ca db/tests/99_zz_answered.sql, 99_zz_ended_work.sql, src/lib/seller-reach.test.ts, tests/e2e/pages.spec.ts; cleanguys apps/cleanguys-native/scripts/sim/hands.mjs (signature stop)
- Done when: every process of every role in every business is done start to finish by hand on the fixed version, the faults found are fixed and live, and the list says what could not be tested.

### REQ-136 Every business repeats the investigations, not only the fixes
- Status: in progress
- Asked: Dec 26 2026 11:48 UTC (owner)
- Owner: "all the relevant edits that have been done to today. Make sure that none of the threads are dormant and none of the work has just been paused and left aside. And also make sure that any of the relevant changes have been done to all of the other businesses." And at 11:49: "any of the work that we did to Karma Cars that resulted in edits that were effective, don't just do the edits, do the work that you did that helped you find those edits as well."
- Rule: each business and the hub repeats the investigations that found faults, then fixes what it finds, and keeps one list with: checked, found, fixed, live.
- Proof: Jan 2 2027 10:20 UTC: the lists exist for all eight businesses and the hub in the project folder almash-port/dec26. The app part is done: one final check of all 8 apps, and the faults it found are fixed on main (ajar 252, boook.ca 235, zillions 234, adrunners 179, piggybank 139, buybackprogram.ca 137, cleanguys 202, tokenrocket.ca 172). Left: the release of those on the sites that are open. Earlier: Dec 26 2026 20:07 UTC: PiggyBank PR 116 (0128, 0129) on main, not live; list in almash-port/dec26/list-piggybank.md; iPhone, iPad and Duo films still open. Earlier: Dec 26 2026 17:24 UTC: Zillions phone app chat with cards live on the server side (PR 186, kit 0.109.0); a real iPhone build not seen yet. Earlier: Dec 26 2026 13:52 UTC: PiggyBank changes and investigations merged (PR 109, 0120, 0122), not live (no server); app pages on iPhone, iPad and Duo still to be looked at.
- Test: zillions tests/unit/mobile-contract.test.ts and the live chat case in tests/e2e/public.spec.ts
- Done when: a list-<business>.md in the project folder almash-port/dec26 exists for all eight businesses and the hub, and every fault on it is live, or merged where the site is not open yet, or has a written reason.

### REQ-137 Every dropdown is searchable
- Status: in progress
- Asked: Dec 26 2026 11:29 UTC (owner)
- Owner: "the drop-down lists, which I've told you several times now to make very searchable, which they're still not"
- Rule: every dropdown in every site, portal and app can be searched by typing. Built once in the kit and switched on by each brand.
- Proof: Dec 26 2026 13:52 UTC: done in code for PiggyBank (PR 109), not live.
- Test: GAP
- Done when: on every live business, website and app, each dropdown can be searched by typing.

### REQ-138 Sitemaps submitted to Google Search Console for every open business
- Status: in progress
- Asked: Dec 26 2026 11:54 UTC (owner)
- Owner: "You've set up the sitemaps for all businesses and submitted them to Google Search Console, right?" And at 11:55: "Search Console is definitely set up on the Almash side."
- Rule: use the properties that already exist and make no new ones. A business whose site is not open yet keeps this on its go-live list.
- Proof: Dec 26 2026: ownership records added Dec 6 for almash.ca, Zillions, CleanGuys, Ajar and Boook. Verified and submitted not proven yet; waits for the owner to sign in as info@almash.ca. Jan 1 2027: the account still asks for its password; part of REQ-151 now.
- Test: GAP
- Done when: each open business's existing property shows Verified and its sitemaps are submitted, and each closed business has this on its go-live list.

### REQ-139 A second, encrypted copy of every backup on the company's Google Drive
- Status: in progress
- Asked: Dec 26 2026 (owner, ported from CarmaCars REQ-1410)
- Owner: "And yeah, put in the Google Drive, why not?"
- Rule: every nightly backup also goes to the company's Google Drive, encrypted, without a laptop.
- Proof: Dec 26 2026: built, merged (PR 556) and on the server, switched off until the owner does the Google steps in docs/runbooks/second-backup-copy.md: infra/lib/drive.sh, .github/workflows/backup-drive.yml, restore-test.yml job second-copy. Earlier: built, not live: infra/lib/drive.sh, .github/workflows/backup-drive.yml and docs/runbooks/second-backup-copy.md, arriving with the hub thread's next pull request.
- Test: infra/tests/drive-backup.test.sh (in CI against a pretend Google)
- Done when: Google Drive is connected, a nightly copy was made without a laptop, and the restore test restored a database fetched back from Drive with equal table counts.

### REQ-140 Renters and guests request on our own site; a business gets the lead, never the customer
- Status: in progress
- Asked: Dec 26 2026 (owner, about Ajar; Boook is the same)
- Owner: "a jar.rent seems to be directing every single renter to those businesses' pages, which is the wrong workflow. Instead, customers should be looking at the item for rent and trying to rent it through our own website, just like Karma Cars does. So it should ask you about your details, the dates, and pretty much everything, that all the information that we would require on Karma Cars, except for, the items on there instead. So insurance is unnecessary, for example. And then that information should be sent to that business, that they have a lead, without giving them the customer's information. And obviously leads should be unfinished contacts as well, and people looking at that page for a while and stuff like that. Same rules as Karma Cars, really. We shouldn't be giving them the option to contact the business directly ever."
- Rule: the request is made on our site with what that kind of rental needs; the business hears it has a lead without the customer's name, email or phone; unfinished requests and long looks count as leads; no page, app screen, email or search data gives a way to contact the business. Business names stay visible (coordinator's choice), as one setting that can be switched off.
- Proof: Jan 2 2027: seen live on ajar.rent and boook.ca by another reader of the sites; the app part is not proven.
- Test: packages/kit/src/sql/tests/54_supplier_leads.sql
- Done when: Ajar and Boook are live with it, site and app.

### REQ-141 One list of everybody waiting on any Almash business, and an email for each new one
- Status: in progress
- Asked: Dec 26 2026 17:06 UTC (owner)
- Owner: "There was no way for me to know that there was somebody waiting for anything on book. I don't know where any of the leads or anything goes for book and ajar and all Almash builds."
- Rule: the hub shows every waiting person of every open brand in one place, and each new one emails the owner.
- Proof: Jan 2 2027: built, not live: hub 0063 puts the person's words first in the list and the email for chats, emails, texts and voicemails, checked with the feed of each of the four open brands; the hub records when Amazon SES delivered the email (docs/changes/hub-0059.md). Open: no brand sends the message of a new lead or request yet; the delivery record needs the SNS topic at Amazon; a chat that code, AI or an agent answers first is listed after its 10 minutes. Earlier: Dec 26 2026 17:50 UTC: live: hub 0047, the hub page /waiting, hub/src/lib/server/waiting.ts, docs/changes/hub-0047.md (release run 51984672863). 15 people waiting were told in one email that Amazon SES accepted at 17:50:37 UTC; arrival in the inbox not confirmed. Open: a waiting chat does not always say what was asked. Earlier: being built in almash PR 590 (hub migration 0047), not live.
- Test: hub/db/tests/44_people_waiting.sql, hub/db/tests/50_waiting_words.sql, hub/src/lib/server/waiting.test.ts, hub/src/lib/server/ses-events.test.ts
- Done when: every new lead, request, live chat and unanswered message of every open brand is in one hub list within two minutes, with the brand, what they want, how long they have waited and a button to answer, and each new one emails him without a hub sign-in.

### REQ-142 Every automatic answer goes code, then the website's AI, then the agents, then a person
- Status: in progress
- Proof: Jan 1 2027 18:43 to 18:51 UTC, tried live as a visitor on Ajar, Zillions, Boook and CleanGuys: a message with two questions got both answers, by code at once or by an agent within 3 minutes; no customer waits for an answer on any of the four. Jan 1 2027 20:44 UTC: emails to hello, support, billing and privacy are answered by the site on Ajar, Zillions and CleanGuys (run 53196674236); our test email to each was answered after 1, 2 and 1 minute (errors-check runs 53202247214, 53202249137, 53202251181). Open: Boook's emails, until its Cloudflare key may place the mail program; the brands whose domain is not open. Kit 0.111.0: packages/kit/src/chat/site-ai.ts (code, then the website's AI), packages/kit/src/agents/route.ts (the step site_first), packages/kit/src/sql/answer-order.sql.tmpl
- Test: packages/kit/src/mail-in/mail-in.test.ts, packages/kit/src/sql/tests/after/mail-answer.sql, infra/cloudflare/mail-in/worker.test.mjs, each business's db/tests/*emails_answered.sql, packages/kit/src/chat/site-ai.test.ts, packages/kit/src/agents/agents.test.ts, agents/sites.test.mjs
- Asked: Dec 26 2026 19:02 UTC (Toronto Dec 26 14:02)
- Owner: "Please ensure that all automatic responses are happening through a code based first, and then through the website's AI, and then through the agents, and then through humans."
- Asked again: Dec 26 2026 21:48 UTC: "Requests are coming in, leads are coming in, and they're not getting responded to. It should never be notifying you of this manually. It should all get auto responses from code, and then from out to AI, and then the agents, and then it should go to me." and 21:58 UTC: "Make sure Almash chats and messages and emails are being responded in the same manner that karma cars ones do."
- Rule: a message moves on only when the step before it has no good answer. Code: the FAQ, the item cards, the rules planner. The website's AI (Workers AI, its own spend line): only from the business's own facts, each answer quotes them, checked by code and by the same money and promise check the agents have. Agents: what is about the person's own case or needs a record. A person: money, complaints, what an agent hands back. An escalation word or "talk to a person" skips the website's AI. It covers chat, request forms, messages and email in every business, and texts on the shared line.
- Rule (Dec 26 21:58 UTC): an email to a brand's desk (hello, support, billing, privacy) is answered like a form: Cloudflare Email Routing hands it to infra/cloudflare/mail-in, the site makes it a lead (packages/kit/src/sql/mail-answer.sql.tmpl), and the same order answers it. A new lead, request or email is taken within two minutes. A second message never disappears behind an answered first one. A silent lister on Ajar: we step in after 4 hours.
- Rule (Jan 1 2027, from our own live tries): a message with two questions gets two answers. Code or the AI answering one of them never ends the message: what is open goes on to an agent, under the answer we had. Our question for a name never replaces an answer. (packages/kit/src/chat/parts.ts, parts.test.ts, kit 0.121.11)
- Done when: on each live business a question the FAQ knows is answered by code, one only the facts know by the website's AI, one about their own case by an agent, and money by a person; the chat keeps which step answered; the three tests above pass. An own-team email to each open brand's desk gets a real answer.

### REQ-143 Today's misses fixed for good, for every agent and every business
- Status: in progress
- Proof: packages/kit/src/sql/six-misses.sql.tmpl, packages/kit/src/sql/refund-once.sql.tmpl, packages/kit/src/comms/quo.ts, agents/agent.mjs, hub/db/migrations/0048_our_own_calls.sql
- Test: packages/kit/src/sql/tests/62_six_misses.sql, packages/kit/src/comms/quo.test.ts, agents/sites.test.mjs, hub/db/tests/37_missed_calls.sql
- Asked: Dec 26 2026 19:24 UTC (Toronto Dec 26 14:24)
- Owner: "Make sure all of these misses and problems are being fixed permanently across all agents and across all businesses."
- Rule: each of these is stopped by code with a test, never by a line in a brief. (1) Who writes again right after our answer is seen again. (2) An automatic text, or "a person will reply", is no answer: the work stays open until a person or a real answer comes. (3) An agent never says something about money that the confirmed order says otherwise. (4) Near the spend limit the agents keep answering people who wait; other work stops first. (5) A refund for the same order is asked once. (6) Our own outgoing call is never a missed call from the customer.
- Done when: each of the six has a kit test (or a database test in each business where the rule is its own), and every live business carries it.

### REQ-144 A notification at each milestone of visitors at once and requests in a day, per business and for all
- Status: in progress
- Asked: Dec 26 2026 19:33 UTC (owner)
- Owner: "there should be like a notification anytime there's a milestone for a number of visitors live or a number of requests in a day across all businesses and across each business."
- Rule: milestones are 5, 10, 25, 50, 100, 250, 500, 1000 and up (CarmaCars starts at 10), each told once a day. Each Almash business and the all-business total (CarmaCars included) by email from the hub, and by a text to the owner's phone inside the text hours (a notification must reach the phone; Dec 26 20:28 UTC); CarmaCars' own by its Admin alert (CarmaCars REQ-1467). PiggyBank is kept apart from the hub and is not counted yet.
- Proof: none yet (hub migration 0049, CarmaCars migration 7860)
- Test: hub/db/tests/45_milestones.sql, hub/src/lib/server/milestones.test.ts
- Done when: live, and a real milestone email arrived at info@almash.ca and a text on the owner's phone.

### REQ-145 Every Almash agent runs, and stays running
- Status: in progress
- Asked: Dec 31 2026 17:10 UTC (Toronto 12:10 pm) and 17:47 UTC (12:47 pm)
- Owner: "And also, all of the Almash agents need to be running as well." and "Don't just fix it temporarily or for now. I want a permanent fix so that these things never happen again. And that applies to everything I ever type."
- Owner (Dec 31 2026 17:35 UTC, Toronto 12:35 pm): "Also, the agents have to do a better job of being proactive based off of website visits and requests being submitted and leads being generated. They have to reach out to everything and not just reach out once. It should be 2, 3, maybe even 4 times per lead and per request and per website visits and everything. It should be live chat messages, it should be texts, it should be emails."
- Owner (Dec 31 2026): "The agents have to look at how we respond and use it to learn what mistakes they're making"
- Rule: replaces the choice of Dec 14 to keep the Almash agents off. Every agent of every open business is switched on, trained and able to take work. The limit for all agents together stays $200 a month: CarmaCars $6 a day, every Almash agent together $10 a month. Each business has its own part of a day (agents/agent.mjs, dayShares); with it used, other work stops and a person who waits is still answered, until the month's credit is used. An agent that took no work for an hour raises an alert that names its business, and so do two failed runs in a row. A new business is counted and watched from its first key. What a person of the team wrote stands: an agent never overrules it. A person judges what can hurt somebody. A lead gets up to four messages in all: the answer, then about 1, 2 and 4 days later, in daytime, and none after they write, buy or say no. The live chat speaks to a visitor up to four times a visit. An agent sends nothing for two hours after a person of ours wrote to the same customer. Once a day an agent reads where a person answered after it and keeps short rules from it; an Admin reads and removes them.
- Proof: Jan 1 2027 18:47 UTC: follow-ups, learning from staff and no follow-up at night are live on Ajar 0272, Boook 0269, CleanGuys 0225 and Zillions 0219, and on main in the other four. 07:08 UTC, read on the server: 20 of 20 agents of the four open businesses and 3 of 3 of the hub are on and trained. agents/agent.mjs (dayShares, shareStep, mark), infra/lib/ops.sh (agents_watch_each), agents/briefs/site.md. Kit 0.120.0: packages/kit/src/sql/follow-ups.sql.tmpl, packages/kit/src/sql/agents-learn.sql.tmpl, packages/kit/src/chat/Nudge.tsx, agents/sites.mjs (siteLearn); each business carries them in its own migration.
- Test: agents/sites.test.mjs, infra/tests/agents-watch.test.sh, packages/kit/src/chat/nudge-plan.test.ts, packages/kit/src/agents/agents.test.ts; in each business a follow_ups and an agents_learn file in db/tests
- Done when: the per-business limit and alert are live on the server; each business whose domain opens later has its agents on the same day; the CarmaCars rules of Dec 31 (learn from what staff wrote, follow up every lead and visit) are carried over with their tests.

### REQ-150 Every business has every CarmaCars feature that fits it, live, and the builds never drift apart again
- Status: in progress
- Asked: Dec 31 2026 17:25 UTC and 17:47 UTC (owner; Toronto Dec 31, 12:25 pm and 12:47 pm)
- Owner: "And it seems like the emails and lead stuff and pretty much all the important stuff we built for Karma Cars isn't applying to all the rest of the Almash builds, which is also an issue. I need you to incorporate everything that Karma Cars has done, whatever relevant to the rest of the Almash builds [...] Please do that ASAP." And at 12:47 pm: "Don't just fix it temporarily or for now. I want a permanent fix so that these things never happen again. And that applies to everything I ever type."
- Owner (Jan 1 2027): "make sure that all the changes are being applied to the rest of the builds."
- Rule: emails and leads first. One ledger (docs/almash-port/carry-over.json) holds every CarmaCars requirement, email and timed job with, for each business, the file that proves it is carried over, or the reason it does not fit. A claim is checked against the business's code and its live version, never against a note. Shared parts are built once in the kit. Each business's emails use its own branding, its own switches and the STOP list. Left to their own requests: search and AI answers, the role agents, click tests, booking by category, the phone apps.
- Proof: Jan 2 2027 09:45 UTC: 199 features, every claim checked against main of each business, and against the running version of five. Not yet built: Ajar 42, Boook 11, Zillions 11, CleanGuys 11, TokenRocket 9, AdRunners 54, BuyBack 10, PiggyBank 25; most of these wait in one release each (the five agents, all off). Earlier: Jan 2 2027: kit 0.131.0 holds the parts the agents need, built, in no business yet (docs/changes/kit-0.131.0.md); the greeting to the team and WhatsApp are hub 0067 and 0068, not live. Earlier: Jan 2 2027 00:40 UTC: one inbox live on Zillions (7ce023ee, schema 0227, zillions PR 228, docs/changes/0226-one-inbox.md), not seen signed in on the live site; incoming texts and calls reach the hub, so they are not in that inbox. Earlier: docs/almash-port/carry-over.json, scripts/check-carry-over.mjs, .github/workflows/carry-over.yml, packages/kit/bin/emails-raised.mjs (read on Jan 1 2027: 4 emails of CleanGuys have a template and no sender, none elsewhere)
- Test: scripts/carry-over.test.mjs, packages/kit/src/ci/notification-registry.test.ts; zillions db/tests inbox file (36 checks), tests/e2e/inbox.spec.ts, tests/unit/mobile/inbox-desk.test.ts
- Done when: the ledger has no open line for a business that is live, every claim in it passes against code and live version, and a daily check fails and says what is missing as soon as CarmaCars gets a feature the ledger does not know.

### REQ-148 Book or buy by category: the customer picks the kind, we pick the item
- Status: in progress
- Asked: Dec 31 2026 17:10 UTC (Toronto Dec 31 12:10)
- Owner: "we need a feature across all Almash builds and even Karma Cars to have a book or purchase by category. So, for example, for Zillions, it would be t-shirt, and you can just pick the cheapest t-shirt. We'll pick it for you. And like hoodie. For Clean Guys, it would just be like just window cleaning, and then we'll just show up. [...] Kind of like how Enterprise does it. These are all things that need to be built out like ASAP."
- Owner (17:47 UTC): "Don't just fix it temporarily or for now. I want a permanent fix so that these things never happen again. And that applies to everything I ever type."
- Rule: one shared part in the kit (src/by-category) that each business configures. Short for the customer: the kind, the dates or size, the price, then pay or request. The price shown is the price. The business's own rule picks the cheapest item that can be sold now. If the picked item changes, the replacement is of the same kind at the same price.
- Rule: every category has something to sell, or says plainly that it does not, and a check tells us when one runs empty.
- Rule: where it fits. Zillions: t-shirt, hoodie and the other kinds. CleanGuys: a service, a day, an address. Ajar: a kind of item, as a request in steps. Boook: a kind of service, as a request in steps. BuyBack: a kind of device to buy. AdRunners: a kind of advertising. TokenRocket and PiggyBank stay crypto only, with no category to buy until the fit is written here.
- Proof: Jan 2 2027: live on ajar.rent/pick and boook.ca/pick (both read today), Zillions ("our pick", schema 0207) and CleanGuys (schema 0212); on main in BuyBack and AdRunners. The empty-category check opens one To do and closes it again.
- Test: each business's db/tests file of by_category
- Done when: each of those businesses sells or takes a request by category on its live site and app, and the empty-category check runs there.

### REQ-151 Every open business is set up to be found by search engines and by AI answers
- Status: in progress
- Asked: Dec 31 2026 12:25 Toronto (owner)
- Owner: "The SEO, AEO, and GEO, and whatever else has not been properly set up for all of the Almash builds. It's only been properly set up for Karma Cars, which is an issue, because I want them all to get traffic. [...] I need you to incorporate everything that Karma Cars has done, whatever relevant to the rest of the Almash builds, and do the same work that you've done on the Karma Cars to the rest when it comes to how we show up on ChatGPT and other search engines and other AIs, to even the testing that you do with all the clicks and buttons and scrolls. Please do that ASAP." At 12:47: "Don't just fix it temporarily or for now. I want a permanent fix so that these things never happen again. And that applies to everything I ever type."
- Rule: each open business (CleanGuys, Ajar, Boook, Zillions, almash.ca) opens for every search and AI crawler, has its sitemaps accepted in Google Search Console and Bing, tells Bing of new and changed pages by itself (IndexNow, with a key no server setting can leave out), states its facts as structured data, llms.txt and llms-full.txt, and has its business listings. A business with no open address keeps the same list for its first day. Ajar keeps its place rule: outside Canada only states and provinces. Accounts, domains and payments are the owner's: each is prepared to the last click. The click and scroll tests are REQ-149.
- Proof: Jan 1 2027, docs/seo/found-online.md: all five open sites answer 200 to eleven search and AI crawlers, 98 sitemap pages read with no fault. Later that day: the key comes from the address (packages/kit/src/seo/indexnow.ts) and Bing took every waiting page of all four businesses (server job outbox-check: CleanGuys 27, Ajar 31, Boook 15, Zillions 17, none waiting). Open: Search Console and Bing Webmaster wait for the owner's sign-in.
- Test: packages/kit/bin/sitemap-check.mjs, packages/kit/src/seo/seo.test.ts
- Done when: for each open business the sitemaps show as accepted in Search Console and Bing, IndexNow has answered 200 or 202, and the table in docs/seo/found-online.md shows before and after.

### REQ-152 Each business answers the questions buyers really ask, in one shared page type
- Status: done
- Asked: Dec 31 2026 12:25 Toronto (owner), the same message as REQ-151
- Owner: "how we show up on ChatGPT and other search engines and other AIs"
- Rule: a fixed set of ten buyer questions per business (docs/seo/found-online.md) has its own page each under /answers: the question as the heading, the true answer in the first sentences, then the facts, the steps and the links to act. Only facts the site already states; a fact we do not have is left out, a service we do not have is not named. The page type, its checks and its structured data are in the kit (packages/kit/src/answers); each business brings its words.
- Proof: Jan 1 2027, read live: ten pages each on cleanguys.ca, zillions.ink, boook.ca and ajar.rent answer 200, a wrong address 404, all are in the sitemap and llms.txt. Ajar hung for 15 minutes after the release because each page asked slow questions for each visitor: repaired, with the test src/lib/held-read.test.ts in ajar.
- Test: packages/kit/src/answers/answers.test.ts
- Done when: the ten pages are live on CleanGuys, Ajar, Boook and Zillions, in the sitemap, in llms.txt and linked from the FAQ page.

### REQ-153 A weekly check that says when a business drops in search or AI answers
- Status: in progress
- Asked: Dec 31 2026 12:25 and 12:47 Toronto (owner), the same messages as REQ-151
- Owner: "Don't just fix it temporarily or for now. I want a permanent fix so that these things never happen again. And that applies to everything I ever type."
- Rule: every week the hub reads each open business as a crawler does (home page, robots.txt, llms.txt, sitemap, a sample of pages and their structured data), and the same ten questions per business are asked to ChatGPT, Gemini and Claude. Both are kept per week on the hub's Growth page. A fault, fewer pages offered, or fewer questions that name us than the time before opens a To do and sends one email. A question check that is late opens a To do too, so it cannot stop unseen.
- Proof: Jan 1 2027: hub 0051 is live (run 53121919570) and has read all five open sites. It caught a real fault the same day: Ajar back on its older version without the Bing key opened the To do "Ajar: search engines meet a fault" at 11:07 UTC. Open: the second week of AI answers (first round Monday Jan 4).
- Test: hub/db/tests/46_found_online.sql, hub/src/lib/found-check.test.ts
- Done when: live, the first two weeks are on the Growth page, and a drop made on a test copy sent its To do and its email.

### REQ-158 Every "could not be done" alert is fixed at its cause, in every business
- Status: in progress
- Proof: packages/kit/src/sql/heal-back-on.sql.tmpl, docs/changes/kit-0.124.0.md, infra/jobs/_shared/errors-check.sql
- Test: packages/kit/src/sql/tests/66_heal_back_on.sql
- Asked: Jan 2 2027 02:05 and 02:35 UTC (Toronto Jan 1, 21:05 and 21:35)
- Owner: "Have you gone through all of the error alerts and alerts that state that something couldn't get done properly and made sure to fix those issues permanently so that it doesn't happen again?" "Make sure all of the changes that have now been done are being applied to everything, and make sure all of the bug reports are completed."
- Found (Jan 2 2027, 02:39 UTC): 47 open To dos in the eight businesses and no open bug report. A repair that switched itself off waited for an Admin for up to 26 days in four businesses. Two businesses showed thousands of failures of jobs that were well, because old failures were never forgotten.
- Rule: a repair that switched itself off comes back after seven days, and its To do closes. Failures are counted for 24 hours. A To do about a month ends with the month. An open To do has a cause that is fixed, a thread that owns it, or a step only a person can take.
- Done when: kit 0.124.0 is live in every business that heals itself, the To dos are counted again by cause, and no bug report is open.

### REQ-159 Every Almash website, portal and app looks and moves as well as CarmaCars
- Status: in progress
- Proof: hub Today screen live Jan 2 2027 07:28 UTC (almash PR 722, run 53265659033). The built hub was opened with made-up data on every page as owner and as Sales, 375 and 1440 wide: 224 openings, no problem. The businesses follow.
- Test: GAP
- Asked: Jan 2 2027 02:40 UTC (Toronto Jan 1 21:40)
- Owner: "The Karma Cars app and website just looks way better than the rest. It seems like they haven't gone through the same level of testing."
- Rule: shared parts go in the kit, each brand keeps its own name, colours and voice. Never a CarmaCars copy. The first business (Boook) is shown to the owner before and after, then the rest follow.
- Done when: every Almash site, portal and app has been put beside CarmaCars on a phone and a computer, each difference is fixed or has a written reason, and the owner has seen the pictures.

### REQ-160 A person is told before visitors notice that a site is overloaded
- Status: in progress
- Proof: infra/lib/ops.sh (strain_look, strain_watch), hub/db/migrations/0059_server_alert_told.sql, docs/changes/hub-0059.md, docs/server/RUNBOOK.md (Strain)
- Test: infra/tests/strain.test.sh, infra/tests/smoke-pg.sh, hub/db/tests/42_waits_and_causes.sql
- Asked: Dec 2 to 4 2026 (about "server busy" and bad gateway pages)
- Owner: "this can never happen again ... is the server overloaded or is this a bug? fix it permanently"
- Rule: Find the cause (load or bug) with evidence, fix it permanently, add monitoring and alerts. One matter gives one alert (REQ-156).
- Done when: an alert reaches a person BEFORE visitors notice, on the Almash server, for every business on it, even when the automatic repair handles the problem.

### REQ-163 Every business shows up in every search that matters to it, on every engine
- Status: in progress
- Asked: Jan 2 2027 11:11 UTC (Toronto 6:11 am)
- Owner: "we should be at 100% of search results across all search engines. Not a small percent. And across all businesses"
- Rule: the target is 100 of 100: for each business, every search on its list finds us in Google, Bing, Brave, ChatGPT, Gemini and Claude. Found means on the first page of a search engine, or named or linked in an AI answer. The list starts as the ten questions of docs/seo/found-online.md and never gets easier. The share is measured every week, for each business and each engine, and an engine that was not measured says so and is never counted as zero or as found. Every live page stays offered to every engine (REQ-155). No one can promise a place in an engine, so a report gives the measured share, never a promise.
- Proof: Jan 2 2027: the plan and the start figures are in docs/seo/every-search-plan.md (ChatGPT and Gemini 0 of 40 each, the rest not measured yet). Open: everything in the plan.
- Test: GAP
- Done when: the Growth page shows each business's share for each of the six engines every week, and each open business stands at 100% on each engine for four weeks in a row.

### REQ-162 Five agents run each business, and every task of an agent that goes has a new owner
- Status: in progress
- Asked: Jan 2 2027 02:35 UTC (Toronto Jan 1, 9:35 pm)
- Owner: "the same agent cut down can be done for the other builds as well"
- Owner: "Get rid of it but make sure each of the tasks it has are able to be completed by other agents"
- Rule: customer service, sales, operations, finance and growth in each business. The agent of a role that goes becomes a desk of one of the five, so no task, tool, limit or history is lost. The admin desk completes its plain tasks; approvals, decisions, publishing and money wait for a person. Agents pass work to each other. A new agent starts only when it is trained and switched on, and the old one keeps the work until then.
- Rule: $10 a month for all agents stays, and the checks on money and promises get no weaker. Customers do not see the names.
- Proof: Jan 2 2027: built in kit 0.128.0, in no business yet: packages/kit/src/sql/five-agents.sql.tmpl, packages/kit/src/agents/FIVE.md, docs/changes/kit-0.128.0.md; the hub's own agents have names (hub/db/migrations/0066_agent_names.sql, docs/changes/hub-0066.md). Kit 0.131.0 joins the engine with its parts (asking a person, reaching staff, outreach, reviews, late invoices: packages/kit/src/agents/PARTS.md, docs/changes/kit-0.131.0.md), all off, in no business yet. Open: the migration in each of the seven businesses, the keys and the switch-on.
- Test: packages/kit/src/sql/tests/67_five_agents.sql, packages/kit/src/sql/tests/45_role_agents.sql, infra/tests/agents-watch.test.sh, hub/db/tests/21_role_agents.sql
- Done when: each open business shows five agents on its Agents page, every kind of work of the old agents is done by one of them on the live site, nobody who waits for an answer waits longer than before, and the month stays within $10.

### REQ-161 Nobody at Almash can read a customer's sign-in or signing code
- Status: in progress
- Asked: Jan 2 2027
- Owner: "Make sure all of the changes that have now been done are being applied to everything"
- Rule: a code that signs a customer in, or signs a document for them, is for that customer only. The phone or the email gets the real code. Every copy that staff, a staff agent or a business can read keeps the words and shows 000000 for the digits: the thread, the pop-up, the inbox list, a business's call and text history, logs and the audit list. CarmaCars did this first; the hub does it for every business on the shared line. A booking number, a price, an address or a door code stays as it is.
- Proof: hub/db/migrations/0064_codes_hidden.sql, docs/changes/hub-0064.md; the hub's part is live Jan 2 2027 09:37 UTC (run 53278742764)
- Test: hub/db/tests/51_codes_hidden.sql, hub/src/lib/phone/code-words.test.ts
- Done when: hub 0064 is live, the count of stored texts that still show a code is 0 on the live hub, and each business that keeps a queue of its own texts or emails hides the code there too.

### REQ-156 Every alert opens what it is about, reads clearly and comes once
- Status: in progress
- Asked: Jan 1 2027 16:44 UTC (Toronto 11:44)
- Owner: "there's a lot of alerts that I click on and it just doesn't go anywhere in the app. Like, you have to do a full audit of all of the automated texts, emails, alerts. There's also just a lot of repetitive alerts that are just kind of weird."
- Owner (Jan 1 2027, 8:30 pm Toronto): "Also, not all the alerts lead to stuff on the app and the website. Like, it should lead you directly to it's being talked about, right?"
- Owner (Jan 1 2027, 9:37 pm Toronto): "You should just automatically know to do all the builds and changes to all of the Almash stuff automatically."
- Rule (second round): an alert about one thing never opens the list it stands in. It opens the record, or the list with that row first and marked (?on=<id>), on the site and in the app; older alerts are put right as well. A page that is right as a whole has its reason in docs/notifications/links.json.
- Rule: an alert, text or email of any business opens the exact record it is about, for every person who gets it, on the site and in the app. It says in plain words what happened; on a Lock Screen with no name, number or amount. One matter gives one alert. Dates read "January 2, 2:05 pm". A release stops when the database links to a page that does not exist.
- Proof: Jan 2 2027: NNNN_alerts_clear, NNNN_alert_words and NNNN_alert_rows are on main of all eight businesses and live on Ajar, Boook, CleanGuys, Zillions and TokenRocket. Open: AdRunners, BuyBack and PiggyBank live. Earlier: packages/kit/bin/alert-links.mjs, docs/changes/kit-0.121.22.md, packages/kit/src/email/say-one.ts, packages/kit/src/sql/plain-words.sql, packages/kit/bin/check-text.sh (a time before a full stop), hub/db/migrations/0055_alerts_clear.sql, hub/db/migrations/0056_alert_words.sql, site/db/migrations/0039_alerts_clear.sql
- Test: packages/kit/src/ci/alert-links.test.ts, packages/kit/src/email/say-one.test.ts, packages/kit/src/time/clock.test.ts, hub/db/tests/01_schema.sql
- Done when: NNNN_alerts_clear is live in all eight businesses, the hub and the site, and a tap on a real alert opened its record in the app on the iPhone Simulator. And NNNN_alert_rows (the second round) is live in all eight businesses and the hub.

### REQ-157 Every lead in every business can be served
- Status: in progress
- Proof: infra/jobs/_shared/outbox-check.mjs (counts of what was asked and who can take it), Ajar PR 249 (mig 0281) and Boook PR 233 (mig 0273): a request emails the business
- Test: GAP
- Asked: Jan 2 2027 02:37 UTC (Toronto Jan 1 21:37)
- Owner: "It seems like a lot of the Almash stuff, leads cannot be actually serviced, which is not good. You have to work on being able to service all of the" (the message stops there)
- Rule (reading of the cut-off message): every lead, request or order a business takes has someone or something that can deliver it: a supplier or crew, a price, a way to pay and a step that moves it on. Where that is missing, it is built, or put to the owner with a recommendation.
- Owner, Jan 2 2027 03:05 UTC (card "Email a business when a real renter asks for its item?"): "Email now, hire a caller later". Ajar and Boook email that business, with no renter details, to say yes or no. No email on file: a To do, and a caller is hired once requests come. The bulk invitations stay off.
- Owner, Jan 2 2027 12:07 UTC (card "Send the CleanGuys and Zillions recruiting letters, once or daily?"): "One test batch of 10 each". 10 cleaning crews and 10 print shops get the letter and one follow-up, then it stops until he says. Done when: both batches have left through the shared outreach code and nothing further goes.
- Done when: for each business, no real lead sits without a next step that can be carried out, and the counts show it.

### REQ-155 Every live page of every business is offered to Google, Bing and Brave, and we see what they take
- Status: done
- Asked: Jan 1 2027 17:30 to 17:33 UTC (Toronto 12:30 to 12:33)
- Owner: "Make sure that Bing and Brave are getting every single page that we've ever built and that are all live." "across all businesses" "I disagree with making it only the strong pages, to be honest. It should be all the pages. You should just be improving what's getting indexed and non-indexed." "maybe the sitemaps have to be improved. I don't really know what you have to do here, but you have to do something because the SEO is doing way, way worse across all websites, I think."
- Rule: all pages, every engine, every business; "strong pages only" is never proposed again. The sitemaps named in robots.txt offer every page. On top of that the hub tells Bing of each open site's pages in sitemap order, the strongest first, at most 10,000 a day for each site, from the day a business opens (new pages keep going out by each site's own queue). No site may turn a search engine's crawler away or close a page that its sitemap offers. When Google reads far fewer pages than before, the business gets an alert.
- Proof: hub/db/migrations/0054_offer_pages.sql, hub/src/lib/server/offer-pages.ts. Jan 1 2027: live since 18:50 UTC (run 53182701970); Bing took the first 10,000 pages each of CleanGuys, Zillions, Boook and Ajar and all 24 of almash.ca by 18:56 UTC. On boook.ca 60 of 60 quick requests as Brave's crawler answer 200 (before: 13 refused). The alert is live since Jan 1 2027 in Boook (schema 0270), Ajar (0273), Zillions (0221) and CleanGuys (0226, 20:24 UTC).
- Test: hub/db/tests/49_offer_pages.sql, hub/src/lib/offer-walk.test.ts, packages/kit/src/sql/tests/20_crawl_watch.sql
- Done when: each open site has had its first daily send taken by Bing, the numbers are on the Growth page, Brave's crawler gets 200 on all five open sites, and the alert is live in each business.

### REQ-154 Every error a business reports is fixed at its cause, and an alert that is over goes away
- Status: in progress
- Proof: hub/db/migrations/0053_closed_todos_setup.sql, hub/src/lib/server/waiting.ts, packages/kit/src/client-error/dom-guard.ts (kit 0.132.0: a page changed by a browser extension is no crash)
- Test: hub/db/tests/44_people_waiting.sql, hub/src/lib/server/waiting.test.ts, packages/kit/src/client-error/dom-guard.test.ts
- Asked: Jan 1 2027 16:44 UTC (Toronto 11:44)
- Owner: "there's an insane amount of errors and issues in the emails and in the alerts and notifications for each business, which has to be fixed ASAP, even on the Search Console stuff."
- Rule: an alert or To do that was closed in a business also closes in the hub, for every business, open or not. A run of ours that fails while we work on a branch sends the owner no email. How the alerts read, repeat and open is the audit of the thread "Audit every automated alert and message".
- Done when: each business's own error list is empty for a day, no closed To do stays open in the hub, and the mail the owner gets about errors is one summary a day.

### REQ-149 Every site is used like a person would, every night: each page opened, scrolled and every control pressed
- Status: in progress
- Proof: simulate/ (one tool for every build), .github/workflows/simulate.yml
- Test: simulate/tool.test.mjs, and the nightly run itself
- Asked: Dec 31 2026 17:10 UTC (Toronto Dec 31 12:10), 17:25 UTC and 17:47 UTC
- Owner: "And we also need to do a full simulation across all Almash builds and Karma cars for every single portal and page for scrolling and clicking and everything, because there's still some bugs to be worked out." and "to even the testing that you do with all the clicks and buttons and scrolls. Please do that ASAP." and "Don't just fix it temporarily or for now. I want a permanent fix so that these things never happen again."
- Owner, Jan 1 2027 16:44 UTC: "You also need to do a full audit of every single scroll, type of click and click on every single type of page, on every single business. And you're not just checking for scrolls and clicks. You have to also just, make sure that everything looks normal on all the business pages, and then make sure that all the changes are being applied to the rest of the builds."
- Rule (Jan 1): the page types come from the build's own code (simulate/routes.mjs), not from a sample: the report names every one that nobody opened. The links inside the emails, texts and alerts that the test copy wrote are opened too. Each page type is also swiped, long pressed, right clicked, walked with Tab and left with Back, and a filled form is sent with a double press. A picture of every page type is kept for a person to look at.
- Rule: one tool, in simulate/, used for every build. It starts the build's own test copy with made-up people, signs in as each role, opens every page type on a phone and a computer, scrolls to the end, presses every button, link, tab, menu and switch, fills and sends every form, also inside windows that open. It never reaches another server. Live sites are only opened and scrolled. Generated pages are sampled per type, and the report says how many there are.
- Rule: it runs at night, apart from the release checks, and never holds up a release (owner, Dec 25: "don't create a fucked up CI"). A fault counts when it happens twice in a row. Only faults that are not in simulate/known/ are reported, in one GitHub issue that closes itself when there are none.
- Done when (Jan 1): every page type of every build is opened, its picture looked at, and each one left out has a written reason.
- Done when: every build has a nightly result with pages checked, faults found and faults fixed, and the issue names only new faults.
