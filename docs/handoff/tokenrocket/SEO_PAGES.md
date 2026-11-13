# TokenRocket SEO pages (programmatic)

Token launch and growth services. Not a local business: the place dimension is replaced by chain, token type and audience. Pages answer "launch a token on <chain>", "<service> for <token type> on <chain>", "<chain> vs <chain> for a token launch" and "how much does it cost to launch a token on <chain>" with live chain data and TokenRocket's own prices.

Read first: `docs/handoff/SEO_STRATEGY.md` in the Almash repo (shared approach, the shared place set in `@almash/kit/places`, the shared generator `@almash/kit/seo-pages`, cross-site linking rules, the totals of every business).

| | |
|---|---|
| Addressable URLs | 301.7 million |
| Launch sitemap | 745 URLs (the 10 chains TokenRocket delivers on; no Ontario rule (not a local business)) |
| Quality rule | Index only chains TokenRocket really delivers on, with live chain data (fees, block time, tooling) and our own prices on the page, at least 8 page-specific facts, no price predictions or listing promises; country layer stays noindex. |
| First family ships in | R2 (TR1 and TR4 for served chains); R3 the rest |

## 1. Page families

**Dimensions.**

| Dimension | Examples | Size | Source |
|---|---|---|---|
| Service | token launch, tokenomics design, smart contract development, audit coordination, community management, KOL campaigns, listing preparation, liquidity planning, website and docs | 25 | TokenRocket service list (check against repo) |
| Chain | Solana, Base, Ethereum, BNB Chain, Arbitrum, TON, Sui, Polygon, Avalanche | 60 | Only chains TokenRocket can deliver on are switched on |
| Token type | meme, utility, governance, RWA, NFT collection, DePIN, AI agent, game | 20 | Fixed list |
| Audience | game studios, DAOs, creators, startups, communities, brands | 40 | Fixed list |
| Task (how-to) | create a token, add liquidity, verify a contract, set up a multisig | 200 | Editorial list |
| Launchpad (alternatives) | public launchpads | 50 | mig `0522` wording |
| Country | for the country layer only | 250 | Off by default |

No place set is used (inventory: not local). Countries (250) appear only in TR7, which stays noindex unless country facts are sourced and reviewed.

**Families and counts.** "Addressable" means the URL grammar can answer it (a valid combination of real terms and real places). Combinations that make no sense (for example "NFT collection liquidity planning on a chain without NFT support") are excluded by a valid-pairs table, not counted.

| ID | Family | URL pattern | Math | Addressable URLs |
|---|---|---|---|---|
| TR1 | Service on chain | `/services/<service>/<chain>` | 25 x 60 | 1,500 |
| TR2 | Service x chain x token type | `/services/<service>/<chain>/<token-type>` | 25 x 60 x 20 | 30,000 |
| TR3 | ... for audience | `/services/<service>/<chain>/<token-type>/for/<audience>` | 30,000 x 40 | 1,200,000 |
| TR4 | Cost questions | `/cost/<service>/<chain>, /cost/launch-a-token-on-<chain>/<token-type>` | 1,500 + 60 x 20 | 2,700 |
| TR5 | Chain comparisons and launchpad alternatives | `/compare/<a>-vs-<b>, /compare/<a>-vs-<b>/for/<token-type>, /alternatives/<launchpad>/<chain>` | 1,770 + 1,770 x 20 + 50 x 60 | 40,170 |
| TR6 | How-to on chain | `/how-to/<task>/<chain>` | 200 x 60 | 12,000 |
| TR7 | Country layer (noindex by default) | `/services/<service>/<chain>/in/<country>, and TR3 x country` | 1,500 x 250 + 1,200,000 x 250 | 300,375,000 |
| | **Total addressable** | | | **301,661,370** |

**Honest read.** About 0.30 billion URLs are addressable, and 99.6% of them are the country layer (TR7), which stays noindex: crypto services are a "your money or your life" topic, Google holds them to a high trust bar, and country pages would need sourced, reviewed legal facts per country that we do not have. Without TR7 the addressable set is about 1.29 million, and the realistic indexed set is the chains TokenRocket actually serves (10 at launch) across TR1, TR2, TR4, TR5 and TR6: tens of thousands at most. Not billions, and saying otherwise would be dishonest.

Languages multiply later families once a language reaches 90% string coverage (CarmaCars mig `2004` rule); they are not counted above.

**Launch slice (stage 1 sitemap).**

| Slice | What | URLs |
|---|---|---|
| TR1 for the served chains | 25 services x 10 chains | 250 |
| TR4 cost pages for the served chains | 25 services x 10 + 10 chains x 20 token types | 450 |
| TR5 comparisons among the served chains | 45 pairs | 45 |
| | **Launch sitemap total** | **745** |

## 2. How the pages are served

Read SEO_STRATEGY.md section 4 for the shared machinery; this section is what TokenRocket sets.

**Generated on demand, never pre-built.** Every family is one dynamic route that reads one SQL function (`public.seo_page(family, term_slug, place_id)` returning one JSON row, the CarmaCars `public.place_hub` pattern of mig `0095`). `generateStaticParams` returns nothing; `next build` makes no database call for these routes (CarmaCars inventory row "Build without database timeouts"). A URL whose term, place or region is unknown or switched off answers 404 before the app renders (CarmaCars `l/edge/scraper-guard.ts` `offMarketPlace`, here in the Worker entry (`web/custom-worker.ts`)).

**Cache layers (the CarmaCars cost guards, as built: Worker entry, KV and R2 page cache, one Cloudflare Cache Rule).**

| Layer | Rule for TokenRocket | CarmaCars source |
|---|---|---|
| Cloudflare edge | One Cache Rule per programmatic prefix (`/services/`, `/cost/`, `/compare/`, `/how-to/`, `/alternatives/`): cache eligible, respect origin. Origin sends `Cache-Control: public, max-age=600, s-maxage=86400, stale-while-revalidate=604800` (1 day at the edge, 7 days stale-while-revalidate). Only plain GET, no query string, no session cookie, 200 without Set-Cookie | `l/edge/page-cache.ts` `PROGRAMMATIC`, `PROGRAMMATIC_TTL_S`, `PROGRAMMATIC_CC` |
| Worker page store | Rendered HTML kept in the OpenNext page cache (KV and R2) and the data-centre copy of `custom-worker.ts`, key = path + template epoch + Worker version, up to 30 days; a miss renders once and stores in the background; concurrent misses for one path wait on one render | `l/edge/global-store.ts` (R2 store, `edge-pages/v1/`), `l/edge/page-cache.ts`, mig `0670` |
| Stale on error | Any good public answer is kept 7 days under a stale key; a 5xx or a render slower than 4 s serves the stale copy with `x-edge-stale` | `page-cache.ts` `serveEdge`, `staleKeep`, `busyPage` |
| One DB read per page | Heavy facts precomputed: shared `geo.place_facts` (kit) and the business's own `seo_place_stats` (counts, medians, next dates) refreshed by pg_cron; `seo_links` and hub lists from a `public_read_cache` table up to an hour old | mig `0533_public_read_cache`, `0534` |
| Render cap | The Worker entry limits concurrent programmatic renders; a crawler that finds the limit reached gets 503 with `Retry-After: 120`; people wait their turn and are never refused | `web/custom-worker.ts`, `l/edge/scraper-guard.ts`, `bot-shield.ts` |
| Crawler pace | Hub spec 10.4: crawlers paced at 60 pages a minute per app in the Worker entry (the `CRAWL_RL` rate-limit binding) (86,400 a day, about 2.6 million a month at most) | hub spec 10.4 |
| CPU guard | From 70% of the Worker CPU-time budget (`limits.cpu_ms`) averaged over 15 minutes, or 70% of the month's render budget (Program setting `seo_render_budget_month`, cache-miss renders counted), crawlers on programmatic paths get 503 `Retry-After: 86400` before render; the saved copy still serves people | mig `1860_r35g3_seo_loop` (usage degrade), `ch/11-03-crawl-scope.md` (70% guard) |
| Search scope | Program setting `search_scope` Full or Core, read without a deploy by robots.txt, the sitemaps, IndexNow and the Worker entry (Core = the launch slice only; deeper paths disallowed and 403 to crawlers) | `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `ch/11-03-crawl-scope.md` |

**Sitemaps.** `/sitemap.xml` is the index; the kit's `chunk()` caps a file at 50,000 URLs (CarmaCars place files use 25,000 by primary key range, priority files 10,000; keep those sizes). All files at the root (Google reads an index only for files at or below its directory, CarmaCars mig `0124`). Order in the index: `/sitemap-priority-1.xml` first (the launch slice and every page with Search Console clicks in the last 28 days), then fixed pages, then one file set per family and region: `/sitemap-tr-<family>-<region>-<n>.xml`. A sitemap lists only pages that pass the quality gate (section 3), are self-canonical and answer 200; `lastmod` is the page's own content date or the template epoch (`lastmod.ts`). Above 50,000 files, `/sitemap-index-<n>.xml` (CarmaCars mig `0110`). Sitemaps are cached an hour and precomputed into `sitemap_files` (mig `0107`, `0109`). Search Console gets up to 500 sitemaps (kit `gsc-plan.ts`); robots.txt names the index files.

**IndexNow.** One key file per domain from Program settings; changed pages first (`indexnow_queue`, batch 100), then the sweep of gated sitemap URLs (batch 1,000, daily ceiling a setting, default 10,000 for a new domain), back-off 429 by Retry-After else 1 hour doubling to a day, 5xx 10 minutes doubling to 6 hours (CarmaCars mig `0097`, `0124`, `0220`, `1101`, `1103`, `web/src/server/seo-job.ts`). Only gated, in-scope URLs are ever sent.

**Internal linking.**

- Hubs: `/services/<service>` > `/services/<service>/<chain>` > token types; chain hubs `/chains/<chain>` list every gated page for the chain.
- Related: the same service on the 4 most similar chains (same VM family), the cost page of the same service and chain, the how-to pages for the chain.
- Case studies (real, with client consent) link to the service-chain page they prove.

Every page also gets breadcrumbs (BreadcrumbList), the kit `relatedLinks` block (at most 6, same hub first), and no page is deeper than 4 clicks from home (kit `clickDepth`, `tooDeep` in the audit). Links point only at pages that pass the gate (a noindexed page is never linked from an indexed page's body; it can be reached through on-site search).

**Canonical and duplicate rules.**

- TR2 pages whose facts equal TR1's (the token type changes nothing for that service) 301 to TR1.
- Comparison pairs have one canonical order (alphabetical); the reverse order 301s.
- Chain aliases (BSC, BNB Smart Chain) are synonyms with 301.

- Synonyms ("Also searched as"): a synonym term's URL answers 301 to its group's URL in one hop, is in no sitemap, and the group page lists the synonyms in a visible line (CarmaCars `f/places/synonyms.ts` `alsoSearched`, mig `2402` section D). A synonym of a synonym is repointed by trigger.
- "near me", "best", "top", "top rated", "affordable", "local", "professional" never get their own URL: they are synonyms of the base page (Google already localises "near me"; separate pages would be duplicates).
- Query strings (sort, filter, page) never change the canonical; robots.txt disallows them on programmatic prefixes.
- Every page is self-canonical only when it passes the gate; a page below the gate carries `noindex, follow` and no canonical (kit `pageMeta`).

## 3. Quality gate

Google indexes pages that carry distinct, useful content. Mass-produced pages that only swap a place or keyword are what Google's scaled content abuse policy targets, and a manual action or a site-wide quality demotion hurts every page on the domain, including the money pages. So the addressable set (section 1) is a URL grammar, not a publishing plan: **a page enters the sitemap, IndexNow and the internal links only when it passes the gate below, and the indexed set grows only as fast as quality and Search Console evidence allow.**

Note on CarmaCars: it ran with its quality gate off (`place_quality_gate`, mig `0095`) and later made every page indexable (mig `1100`), because every one of its place pages had live cars, prices and distances. It still needed the Core search scope to keep crawl CPU in check (`ch/11-03-crawl-scope.md`). TokenRocket starts on a new domain with little authority, so here the gate is **on** by default and is the only way into the sitemap.

**What makes each page unique (real data, never invented).** Every sentence comes from the database or a value computed for that page; a missing fact drops its sentence, never a filler line (CarmaCars mig `1100` scaled-content rule, `features/seo/depth.ts`).

| Family | Page-specific data that must be on the page |
|---|---|
| TR1 | Live chain facts: median transaction fee (7-day), block time, token standard, main DEXs and their 30-day volume, TVL (DefiLlama public API), wallets and explorers; TokenRocket's own price and timeline for the service on that chain; projects delivered on that chain (count, consented case studies) |
| TR2 | What the token type changes for that service on that chain (standards, tooling, typical supply design) and its price effect |
| TR4 | Cost table: on-chain costs computed from live fees, our fee, optional third-party costs named generically with ranges |
| TR5 | Side-by-side live figures of both chains; launchpad alternatives: our own process and fees, not-affiliated sentence |
| TR6 | Step list with the chain's real tooling and current fee for each step |

All families also carry: the writing kit text (250 to 600 words, banks written for TokenRocket, chosen per address by hash, CarmaCars `features/kit/engine.ts`), FAQs answered with this page's own numbers (FAQPage JSON-LD only when at least 3 answers carry page data), reviews from customers in this place or region when there are real ones (never invented, never AggregateRating without `seo_rating_min_reviews` own reviews), and photos only when real and licensed for that subject.

**Minimum uniqueness rule (`app.seo_page_score`, computed when the page's facts change, stored with the page row).**

1. Data facts: at least **8** facts specific to this page (a fact shared by every sibling page in the family does not count).
2. Delivery: the chain is switched on (TokenRocket delivers on it) and its live data feed refreshed within 48 hours; a stale feed turns the chain's pages noindex until it refreshes. No page states price predictions, returns or guaranteed listings (copy check refuses them).
3. Text: kit text at least 250 words; near-duplicate check (MinHash over five-word shingles, 128 hashes) below 0.5 similarity to every sibling page in the same family and place ring; the CI test (`kit.test.ts` port) samples 10,000 addresses and fails above 1% near-duplicates (CarmaCars measured 0).
4. No dead end: at least 3 indexed links out to related pages and a working lead form or booking action.

| Score | Page answers | Sitemap / IndexNow | Linked from indexed pages |
|---|---|---|---|
| Passes 1 to 4 | 200, `index, follow`, self-canonical | Yes | Yes |
| Fails any of 1 to 4 but the place and term exist | 200 for people, `noindex, follow`, no canonical | No | No |
| Region or term switched off, unknown place | 404 before render | No | No |
| Synonym | 301 to the group page | No | No |

Program settings (Admin > Settings > Search, Admin only, audited): `place_quality_gate` (on), `seo_min_facts` (8), `seo_chain_feed_max_age_h` (48), `search_scope` (Core at launch), one index switch per family, one enable switch per region.

**Rollout (not a local business, so the Ontario-first rule does not apply; the stages below play the same role: smallest proven set first, expand on evidence).**

| Stage | What is in the sitemap | Go to the next stage when (Search Console, 28-day window) | When it does not hold |
|---|---|---|---|
| 1 | Launch slice: TR1, TR4, TR5 for the 10 served chains (about 745 URLs) | Indexed share 60% or more, impressions growing 4 weeks in a row, no manual action | Hold; rewrite striking-distance pages |
| 2 | TR2 and TR6 for served chains | Same conditions | Hold or pull back the lowest-scoring half |
| 3 | New chains as delivery starts; TR3 for audiences with real case studies; TR7 never without reviewed country facts | Same conditions | Stays off |

**Growth loop (CarmaCars mig `1860`, `2350`, `2640`, kit `gsc-sync.ts`, `gsc-plan.ts`).** Search Console sync every 3 hours (per page, per page+query); "striking distance" = average position 5 to 30 with 100+ impressions, and "shown a lot, clicked little" = CTR under 1.0% with 100+ impressions. Those pages enter the rewrite queue (up to 5 a day, `seo-queue.mjs` / `seo-import.mjs` flow of `docs/seo-batches.md`): the copy is rewritten from the page's facts and the data block is deepened (more local data, a better FAQ), never padded. Pages not indexed after 30 days are re-sent on a growing schedule (50 URL inspections a day). Coverage is counted by bucket (indexed, crawled not indexed, discovered, unknown) for the priority set and the long tail apart (mig `1103`). A family is expanded only by the stage table above; a family whose indexed share stays under 20% for 8 weeks has its lowest-scoring half set to noindex while its data is improved.

## 4. CarmaCars files to copy (read-only repo; paths use the inventory short forms)

| Piece | CarmaCars files and migrations | What to change for TokenRocket |
|---|---|---|
| Terms and synonyms | mig `0095` (`place_terms`), `0098` (term rows), `0115` (coverage, synonyms), `2402` section D (`canonical_slug`, group triggers), `f/places/synonyms.ts` | Rename `place_terms` to `seo_terms`; vertical values become this business's families; seed the term and synonym rows listed in section 1. |
| Page route | `web/src/app/car-rental/[slug]/[place]`, `web/src/app/car-rental/[slug]/page.tsx`, `f/places/{route,HubPage,ServicePage,PlaceLeadForm,data,copy}.tsx?` | One route per family prefix; `HubPage` sections become this business's blocks; lead form posts to this business's `submit_place_lead` kinds. |
| Page read | mig `0095` `public.place_hub`, `2402` (wrapped version with synonyms and market mask) | `public.seo_page(family, term, place)`: one JSON row with facts, score, links; refuses off-region places. |
| Writing kit | `f/kit/{engine,facts,pages,plans,KitText,index}.ts`, `f/kit/lib/*.ts`, `f/kit/kit.test.ts` | Engine as is. Rewrite every bank in `lib/` for this business (no car words); keep the 10,000-address test with the same thresholds. |
| Depth sections | `f/seo/{depth,depth-data,local-data,facts,business,business-data}.ts`, `Depth.tsx`, mig `1100` | Sections become this business's data blocks (section 3 table); `local-data.ts` holds only vetted facts per city. |
| SEO data loads | `web/scripts/{seo-data,seo-import}.mjs`, `wf/seo-data.yml`, mig `0149`, `2001` | Feeds become this business's sources; runs as a server job (hub spec D9: no scheduled GitHub workflows). |
| Copy checks | `f/seo/{copy,copy-lint}.ts`, `scripts/check-seo-copy.mjs`, `web/tests/lint/{seo-audit,linkcheck}.mjs` | Kit `copy-lint.ts` and `audit.ts` first; add this business's banned words and the honesty rules of section 1. |
| Sitemaps | `web/src/app/sitemap*.xml/route.ts`, `app/sitemap-files/{index,priority,places}/[file]/route.ts`, `f/seo/sitemap.ts`, mig `0107`, `0109`, `0110`, `0115`, `0119`, `0124`, `0128` | Use kit `seo/sitemap.ts` (`urlset`, `sitemapIndex`, `chunk`); file families renamed per section 2; gated URLs only. |
| IndexNow | `web/src/server/seo-job.ts`, `f/seo/sweep.test.ts`, mig `0097` (`indexnow_*`), `0124`, `0220`, `1101`, `1103` | As is; daily ceiling default 10,000 for a new domain; sweep reads gated sitemap rows only. |
| Search Console and growth loop | `f/seo/{gsc-sync,gsc-plan,coverage,actions-model}.ts`, `ActionsView.tsx`, `SeoAdmin.tsx`, `GscCard.tsx`, `web/scripts/{gsc,gsc-coverage,seo-queue}.mjs`, mig `0564`, `1103`, `1860`, `2350`, `2640` | Kit already has `gsc-google`, `gsc-sync`, `gsc-plan`, `coverage` (use them); port the SQL of `1860`/`2350`/`2640` and the Admin page. |
| Cache and cost guards | `l/edge/{page-cache,global-store,crawl-scope,bot-shield,scraper-guard}.ts`, `web/custom-worker.ts`, mig `0533`, `0534`, `1860` | Copy as is: the Worker entry (`web/custom-worker.ts`) + one Cloudflare Cache Rule (section 2 table); keep the path regex, TTLs, stale rules and the 70% guard. |
| Reviews on pages | mig `2002_r36s_reviews_everywhere`, `web/src/components/Reviews.tsx`, `f/seo/{reviews-ld.ts,SiteReviews.tsx}` | Kit `reviews-ld.ts`; reviews filtered to this place or region when there are enough. |
| Alternatives and comparisons | mig `0522_seo_alternatives`, `1102_r35m_01_motors_terms`, `2003_r36s_page_families` | Same wording rule: the other company is named only as what was searched, with the not-affiliated sentence, and nothing is said about it; our own figures only. |
| Scope and market switches | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Set switches instead of regions (chains, coins, countries or roles on and off), per-family index switches, `search_scope`. |


Migrations are renumbered into this repo's `db/migrations/` and never edited after they are applied. Every CarmaCars noun (car, vehicle, rental, renter, fleet, delivery reach) is renamed; the copy check fails on CarmaCars words in TokenRocket source.

## 5. Releases and acceptance

| Release | SEO pages work |
|---|---|
| R2 | TR1 and TR4 for the served chains, live chain data feed (server job), sitemaps, IndexNow, cache, Search Console (the plan put programmatic SEO in R3; the first family moves up because it needs no place set) |
| R3 | TR2, TR5, TR6 (the plan's "Content and programmatic SEO") |
| R4 | TR3 for audiences with case studies; TR7 stays off unless reviewed facts exist |

Acceptance for the first family (live site; each is a test or a command):

- [ ] `/services/token-launch/solana` answers 200 with the live median fee, block time, DEX volume (each with source and date), our price and timeline, at least 8 page-specific facts, Breadcrumb + Service + FAQPage JSON-LD; the copy check refuses a sentence promising returns or a listing.
- [ ] Stopping the chain feed for 49 hours turns that chain's pages `noindex, follow` and removes them from the sitemap (DB test).
- [ ] The second request for the same page shows `cf-cache-status: HIT` and the Worker log shows no render; a burst of 300 distinct uncached pages a minute with a crawler user agent stays inside the Worker CPU budget, gets 503 with Retry-After once the render queue is full, and a person's request in the same minute gets 200.
- [ ] A page below the gate answers 200 with `noindex, follow`, is absent from every sitemap file and the IndexNow queue, and no indexed page links to it (DB test plus linkcheck).
- [ ] A synonym URL answers 301 to its group page in one hop; the group page shows "Also searched as: ..."; a place (or chain, coin, country, role) in a switched-off set answers 404 with no database call in the log.
- [ ] Every sitemap file holds at most 50,000 URLs (place files 25,000); `/sitemap-priority-1.xml` is first in the index; 500 sampled sitemap URLs all answer 200, indexable and self-canonical (linkcheck).
- [ ] `kit.test.ts` over 10,000 sampled addresses: no unfilled slot, word counts in range, Flesch 50 or more, near-duplicates (similarity 0.5 or more) under 1%.
- [ ] A changed page is in the IndexNow queue within one tick; a mocked 429 pauses the queue until Retry-After.
- [ ] Search Console connected, sitemap index submitted, the 3-hourly sync fills the striking-distance list (shown empty with a plain reason until data exists).

Expansions are not new code: each later family is a term set, a route prefix and its data block, switched on by Program settings once its stage condition (section 3) holds.
