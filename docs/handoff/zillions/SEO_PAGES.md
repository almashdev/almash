# Zillions SEO pages (programmatic)

Custom merch (design, decorate, ship). Programmatic pages answer "custom <product> <place>", "custom <product> for <audience>", "<decoration> <product>" and price questions with Zillions' own prices, decoration options, production times and shipping to that place.

Read first: `docs/handoff/SEO_STRATEGY.md` in the Almash repo (shared approach, the shared place set in `@almash/kit/places`, the shared generator `@almash/kit/seo-pages`, cross-site linking rules, the totals of every business).

| | |
|---|---|
| Addressable URLs | 8.46 billion |
| Launch sitemap | 19,324 URLs (top 40 products in the 444 Ontario municipalities, cost pages for them, shipping pages for Ontario municipalities) |
| Quality rule | Index only with at least 8 page-specific facts including a real price from the pricing engine and the delivery date and shipping cost to that place; audience and neighbourhood pages also need a local signal (orders shipped there or local club/school counts); else noindex. |
| First family ships in | R1 (ZI1 Ontario municipalities, ZI6), R2 (ZI2, ZI4) |

## 1. Page families

**Dimensions.**

| Dimension | Examples | Size | Source |
|---|---|---|---|
| Product type | t-shirts, hoodies, hats, mugs, tote bags, stickers, banners, jerseys, polos, water bottles | 300 | Catalogue (supplier feeds); synonyms (tees, sweatshirts ...) 301 |
| Decoration | screen print, embroidery, DTG, DTF, heat transfer, sublimation, laser engraving, pad print | 8 (1,200 valid product pairs) | Valid-pairs table from the catalogue |
| Audience / occasion | sports teams, schools, churches, weddings, family reunions, restaurants, real estate teams, startups, charities, events | 150 (13,500 valid product pairs) | Fixed list; valid pairs |
| Modifier (own page) | bulk, no minimum, rush, eco, lowest price | 5 (1,500 pairs) | Only when the catalogue backs it (a no-minimum page lists only no-minimum items) |
| Blank style x colour | supplier style numbers x colours | 5,000 x 4 decorations x 30 colours | Supplier feeds (catalogue terms checked) |
| Quantity band | 12, 24, 50, 100, 250, 500, 1,000 | 7 | Pricing engine |
| Comparison / alternative | DTG vs screen print per product; other merch platforms | 28 pairs, 30 brands | mig `0522` wording |
| Place | ship-to place | P | `@almash/kit/places` |

P = places: Canada + US about 120,000 (cities, towns, neighbourhoods, counties and regions, Canadian FSAs and US ZCTAs), Ontario about 5,000, GTA about 800. Planning estimates from SEO_STRATEGY.md section 3; the places build's `counts.json` replaces them.

**Families and counts.** "Addressable" means the URL grammar can answer it (a valid combination of real terms and real places). Combinations that make no sense (for example "embroidered mugs" or "custom hard hats for weddings") are excluded by a valid-pairs table, not counted.

| ID | Family | URL pattern | Math (place = P) | Canada + US | Ontario | GTA |
|---|---|---|---|---|---|---|
| ZI1 | Product in place | `/custom/<product>/<place>` | 300 x P | 36,000,000 | 1,500,000 | 240,000 |
| ZI2 | Product x decoration in place | `/custom/<product>/<decoration>/<place>` | 1,200 pairs x P | 144,000,000 | 6,000,000 | 960,000 |
| ZI3 | Product for audience in place | `/custom/<product>/for/<audience>/<place>` | 13,500 pairs x P | 1,620,000,000 | 67,500,000 | 10,800,000 |
| ZI4 | Product with modifier in place | `/custom/<product>/<modifier>/<place>` | 1,500 pairs x P | 180,000,000 | 7,500,000 | 1,200,000 |
| ZI5 | Blank style pages (no place) | `/blanks/<brand-style>/<decoration>/<colour>` | 5,000 x 4 x 30 | 600,000 | 600,000 | 600,000 |
| ZI6 | Cost questions (no place: the price is the same everywhere) | `/cost/custom-<product>/<decoration>/<qty>` | 1,200 x 7 | 8,400 | 8,400 | 8,400 |
| ZI6b | Shipping to a place | `/shipping/<place>` | 1 x P | 120,000 | 5,000 | 800 |
| ZI7 | Comparisons and alternatives (no place) | `/compare/<a>-vs-<b>/<product>, /alternatives/<brand>/<product>` | 3,000 valid + 30 x 300 | 12,000 | 12,000 | 12,000 |
| ZI8 | Audience x decoration in place | `/custom/<product>/for/<audience>/<decoration>/<place>` | 13,500 x 4 valid decorations x P | 6,480,000,000 | 270,000,000 | 43,200,000 |
| | **Total addressable** | | | **8,460,740,400** | **353,125,400** | **57,021,200** |

**Honest read.** About 8.5 billion URLs are addressable, and 8.1 billion of them are the audience families (ZI3, ZI8) multiplied by every ship-to place. Shipping a hoodie to a town is real, but a page for every audience in every town says almost nothing that the national audience page does not. Expect ZI3 and ZI8 to be indexable only at city level with real local signals (orders shipped there, local clubs and schools counts); neighbourhood-level audience pages stay noindex. ZI5 blank-style pages are the strongest non-local family (real specs, real prices) and are not place-bound.

Languages multiply later families once a language reaches 90% string coverage (CarmaCars mig `2004` rule) (French for Canada first); they are not counted above.

**Launch slice (stage 1 sitemap).**

| Slice | What | URLs |
|---|---|---|
| ZI1 x Ontario municipalities | top 40 products x 444 Ontario municipalities | 17,760 |
| ZI6 cost pages | top 40 products x their valid decorations (4 on average) x 7 quantity bands | 1,120 |
| ZI6 shipping | /shipping/<place> for the 444 Ontario municipalities | 444 |
| | **Launch sitemap total** | **19,324** |

## 2. How the pages are served

Read SEO_STRATEGY.md section 4 for the shared machinery; this section is what Zillions sets.

**Generated on demand, never pre-built.** Every family is one dynamic route that reads one SQL function (`public.seo_page(family, term_slug, place_id)` returning one JSON row, the CarmaCars `public.place_hub` pattern of mig `0095`). `generateStaticParams` returns nothing; `next build` makes no database call for these routes (CarmaCars inventory row "Build without database timeouts"). A URL whose term, place or region is unknown or switched off answers 404 before the app renders (CarmaCars `l/edge/scraper-guard.ts` `offMarketPlace`, here in the Worker entry (`web/custom-worker.ts`)).

**Cache layers (the CarmaCars cost guards, as built: Worker entry, KV and R2 page cache, one Cloudflare Cache Rule).**

| Layer | Rule for Zillions | CarmaCars source |
|---|---|---|
| Cloudflare edge | One Cache Rule per programmatic prefix (`/custom/`, `/blanks/`, `/cost/`, `/shipping/`, `/compare/`, `/alternatives/`): cache eligible, respect origin. Origin sends `Cache-Control: public, max-age=600, s-maxage=86400, stale-while-revalidate=604800` (1 day at the edge, 7 days stale-while-revalidate). Only plain GET, no query string, no session cookie, 200 without Set-Cookie | `l/edge/page-cache.ts` `PROGRAMMATIC`, `PROGRAMMATIC_TTL_S`, `PROGRAMMATIC_CC` |
| Worker page store | Rendered HTML kept in the OpenNext page cache (KV and R2) and the data-centre copy of `custom-worker.ts`, key = path + template epoch + Worker version, up to 30 days; a miss renders once and stores in the background; concurrent misses for one path wait on one render | `l/edge/global-store.ts` (R2 store, `edge-pages/v1/`), `l/edge/page-cache.ts`, mig `0670` |
| Stale on error | Any good public answer is kept 7 days under a stale key; a 5xx or a render slower than 4 s serves the stale copy with `x-edge-stale` | `page-cache.ts` `serveEdge`, `staleKeep`, `busyPage` |
| One DB read per page | Heavy facts precomputed: shared `geo.place_facts` (kit) and the business's own `seo_place_stats` (counts, medians, next dates) refreshed by pg_cron; `seo_links` and hub lists from a `public_read_cache` table up to an hour old | mig `0533_public_read_cache`, `0534` |
| Render cap | The Worker entry limits concurrent programmatic renders; a crawler that finds the limit reached gets 503 with `Retry-After: 120`; people wait their turn and are never refused | `web/custom-worker.ts`, `l/edge/scraper-guard.ts`, `bot-shield.ts` |
| Crawler pace | Hub spec 10.4: crawlers paced at 60 pages a minute per app in the Worker entry (the `CRAWL_RL` rate-limit binding) (86,400 a day, about 2.6 million a month at most) | hub spec 10.4 |
| CPU guard | From 70% of the Worker CPU-time budget (`limits.cpu_ms`) averaged over 15 minutes, or 70% of the month's render budget (Program setting `seo_render_budget_month`, cache-miss renders counted), crawlers on programmatic paths get 503 `Retry-After: 86400` before render; the saved copy still serves people | mig `1860_r35g3_seo_loop` (usage degrade), `ch/11-03-crawl-scope.md` (70% guard) |
| Search scope | Program setting `search_scope` Full or Core, read without a deploy by robots.txt, the sitemaps, IndexNow and the Worker entry (Core = the launch slice only; deeper paths disallowed and 403 to crawlers) | `l/edge/crawl-scope.ts`, `l/edge/bot-shield.ts`, `ch/11-03-crawl-scope.md` |

**Sitemaps.** `/sitemap.xml` is the index; the kit's `chunk()` caps a file at 50,000 URLs (CarmaCars place files use 25,000 by primary key range, priority files 10,000; keep those sizes). All files at the root (Google reads an index only for files at or below its directory, CarmaCars mig `0124`). Order in the index: `/sitemap-priority-1.xml` first (the launch slice and every page with Search Console clicks in the last 28 days), then fixed pages, then one file set per family and region: `/sitemap-zi-<family>-<region>-<n>.xml`. A sitemap lists only pages that pass the quality gate (section 3), are self-canonical and answer 200; `lastmod` is the page's own content date or the template epoch (`lastmod.ts`). Above 50,000 files, `/sitemap-index-<n>.xml` (CarmaCars mig `0110`). Sitemaps are cached an hour and precomputed into `sitemap_files` (mig `0107`, `0109`). Search Console gets up to 500 sitemaps (kit `gsc-plan.ts`); robots.txt names the index files.

**IndexNow.** One key file per domain from Program settings; changed pages first (`indexnow_queue`, batch 100), then the sweep of gated sitemap URLs (batch 1,000, daily ceiling a setting, default 10,000 for a new domain), back-off 429 by Retry-After else 1 hour doubling to a day, 5xx 10 minutes doubling to 6 hours (CarmaCars mig `0097`, `0124`, `0220`, `1101`, `1103`, `web/src/server/seo-job.ts`). Only gated, in-scope URLs are ever sent.

**Internal linking.**

- Hubs: `/custom/<product>` (national) > province > municipality > neighbourhood; audience hubs `/for/<audience>` link their gated product pages.
- Related products: the 6 products most often ordered together (real orders), else catalogue siblings.
- Nearby places: 6 nearest gated places with the same product.
- Blank style pages link to the product pages that use them and to the cost page of their decoration.

Every page also gets breadcrumbs (BreadcrumbList), the kit `relatedLinks` block (at most 6, same hub first), and no page is deeper than 4 clicks from home (kit `clickDepth`, `tooDeep` in the audit). Links point only at pages that pass the gate (a noindexed page is never linked from an indexed page's body; it can be reached through on-site search).

**Canonical and duplicate rules.**

- White label: reseller storefronts (`<brand>.zillions.ca` and custom domains) never serve the programmatic families; their catalogue pages carry a canonical to the Zillions page of the same product or `noindex`. Many hosts with the same catalogue would otherwise be duplicate content at scale.
- A product-x-decoration page whose product has one decoration 301s to ZI1.
- Cost pages do not take a place: the price is the same everywhere, so a place version would be a duplicate; place-specific facts (delivery date, shipping) live on ZI1 and `/shipping/<place>`.

- Synonyms ("Also searched as"): a synonym term's URL answers 301 to its group's URL in one hop, is in no sitemap, and the group page lists the synonyms in a visible line (CarmaCars `f/places/synonyms.ts` `alsoSearched`, mig `2402` section D). A synonym of a synonym is repointed by trigger.
- "near me", "best", "top", "top rated", "affordable", "local", "professional" never get their own URL: they are synonyms of the base page (Google already localises "near me"; separate pages would be duplicates).
- Query strings (sort, filter, page) never change the canonical; robots.txt disallows them on programmatic prefixes.
- Every page is self-canonical only when it passes the gate; a page below the gate carries `noindex, follow` and no canonical (kit `pageMeta`).

## 3. Quality gate

Google indexes pages that carry distinct, useful content. Mass-produced pages that only swap a place or keyword are what Google's scaled content abuse policy targets, and a manual action or a site-wide quality demotion hurts every page on the domain, including the money pages. So the addressable set (section 1) is a URL grammar, not a publishing plan: **a page enters the sitemap, IndexNow and the internal links only when it passes the gate below, and the indexed set grows only as fast as quality and Search Console evidence allow.**

Note on CarmaCars: it ran with its quality gate off (`place_quality_gate`, mig `0095`) and later made every page indexable (mig `1100`), because every one of its place pages had live cars, prices and distances. It still needed the Core search scope to keep crawl CPU in check (`ch/11-03-crawl-scope.md`). Zillions starts on a new domain with little authority, so here the gate is **on** by default and is the only way into the sitemap.

**What makes each page unique (real data, never invented).** Every sentence comes from the database or a value computed for that page; a missing fact drops its sentence, never a filler line (CarmaCars mig `1100` scaled-content rule, `features/seo/depth.ts`).

| Family | Page-specific data that must be on the page |
|---|---|
| ZI1 | From-price for 12, 50 and 100 units (pricing engine); production days and delivery date to that place, shipping cost from the carrier rate table; local pickup or nearest production partner distance when one exists; orders shipped to that place in 12 months (count, 3 or more); photos of real orders with consent; reviews from that province |
| ZI2 | Decoration-specific price, minimums, max colours or stitch count, wash durability, which blanks support it |
| ZI3 / ZI8 | Local signal: count of sports clubs, schools, places of worship, venues for that audience in the place (OpenStreetMap, ODbL); orders for that audience in that province; the products that audience orders most |
| ZI4 | Only items that satisfy the modifier with their prices (no-minimum items, rush cut-off time, eco materials) |
| ZI5 | Supplier specs (weight, fabric, sizes, colours), live stock band, decorated price per band |
| ZI6 | Price table for that product, decoration and quantity from the pricing engine with what changes it; shipping pages: carriers, days and price bands to that place |
| ZI7 | Our own figures only; not-affiliated sentence |

All families also carry: the writing kit text (250 to 600 words, banks written for Zillions, chosen per address by hash, CarmaCars `features/kit/engine.ts`), FAQs answered with this page's own numbers (FAQPage JSON-LD only when at least 3 answers carry page data), reviews from customers in this place or region when there are real ones (never invented, never AggregateRating without `seo_rating_min_reviews` own reviews), and photos only when real and licensed for that subject.

**Minimum uniqueness rule (`app.seo_page_score`, computed when the page's facts change, stored with the page row).**

1. Data facts: at least **8** facts specific to this page (a fact shared by every sibling page in the family does not count).
2. Inventory: the product has at least 3 live, priced catalogue items with stock; audience and neighbourhood pages also need a local signal (orders shipped there 3 or more, or 5 or more matching OpenStreetMap features).
3. Text: kit text at least 250 words; near-duplicate check (MinHash over five-word shingles, 128 hashes) below 0.5 similarity to every sibling page in the same family and place ring; the CI test (`kit.test.ts` port) samples 10,000 addresses and fails above 1% near-duplicates (CarmaCars measured 0).
4. No dead end: at least 3 indexed links out to related pages and a working lead form or booking action.

| Score | Page answers | Sitemap / IndexNow | Linked from indexed pages |
|---|---|---|---|
| Passes 1 to 4 | 200, `index, follow`, self-canonical | Yes | Yes |
| Fails any of 1 to 4 but the place and term exist | 200 for people, `noindex, follow`, no canonical | No | No |
| Region or term switched off, unknown place | 404 before render | No | No |
| Synonym | 301 to the group page | No | No |

Program settings (Admin > Settings > Search, Admin only, audited): `place_quality_gate` (on), `seo_min_facts` (8), `seo_min_items` (3), `seo_local_signal_min` (3 orders or 5 features), `search_scope` (Core at launch), one index switch per family, one enable switch per region.

**Rollout (Ontario first, matching CarmaCars' decision in mig `2402`: "Keep it to every neighborhood in Ontario"; other regions stay loaded but switched off).**

| Stage | What is in the sitemap | Go to the next stage when (Search Console, 28-day window) | When it does not hold |
|---|---|---|---|
| 1 | Launch slice: ZI1 top 40 x Ontario municipalities, ZI6 (about 19,300 URLs) | Indexed share of the slice 60% or more (coverage sample), 'Crawled, currently not indexed' under 30%, impressions growing 4 weeks in a row, no manual action | Hold; rewrite striking-distance pages; deepen data; no new URLs |
| 2 | ZI1 all products in Ontario municipalities; ZI2 and ZI4; ZI5 for the top 500 styles | Same three conditions on the new set | Hold or pull the lowest-scoring half back to noindex |
| 3 | Other provinces (Zillions ships Canada-wide); ZI3 at municipality level where the local signal holds; ZI7; US only when US shipping is live; ZI8 and neighbourhood levels last | Same conditions per region and family; each new region only where the business really serves or ships | Region stays switched off |

**Growth loop (CarmaCars mig `1860`, `2350`, `2640`, kit `gsc-sync.ts`, `gsc-plan.ts`).** Search Console sync every 3 hours (per page, per page+query); "striking distance" = average position 5 to 30 with 100+ impressions, and "shown a lot, clicked little" = CTR under 1.0% with 100+ impressions. Those pages enter the rewrite queue (up to 5 a day, `seo-queue.mjs` / `seo-import.mjs` flow of `docs/seo-batches.md`): the copy is rewritten from the page's facts and the data block is deepened (more local data, a better FAQ), never padded. Pages not indexed after 30 days are re-sent on a growing schedule (50 URL inspections a day). Coverage is counted by bucket (indexed, crawled not indexed, discovered, unknown) for the priority set and the long tail apart (mig `1103`). A family is expanded only by the stage table above; a family whose indexed share stays under 20% for 8 weeks has its lowest-scoring half set to noindex while its data is improved.

## 4. CarmaCars files to copy (read-only repo; paths use the inventory short forms)

| Piece | CarmaCars files and migrations | What to change for Zillions |
|---|---|---|
| Place set (shared) | `web/scripts/places/{build,load}.mjs`, `web/src/features/places/gazetteer.ts`, `/place-data` page, `.github/workflows/places.yml`, mig `0095` (places, place_regions), `0108` | Do not copy per business: use `@almash/kit/places` (SEO_STRATEGY.md section 3). Load the shared release into `geo.*` with `almash-places load`. |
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
| Scope and market switches | mig `2350_r37_seo_market`, `2402_r40_seo_scope`, `2403` | Region switches (Ontario on, every other region off), per-family index switches, `search_scope`. |


Migrations are renumbered into this repo's `db/migrations/` and never edited after they are applied. Every CarmaCars noun (car, vehicle, rental, renter, fleet, delivery reach) is renamed; the copy check fails on CarmaCars words in Zillions source.

## 5. Releases and acceptance

| Release | SEO pages work |
|---|---|
| R1 | ZI1 for the top 40 products in Ontario municipalities, ZI6 cost and shipping pages, place set, sitemaps, IndexNow, cache, Search Console; white-label hosts canonical/noindex rule |
| R2 | ZI2, ZI4, all products in Ontario |
| R5 | ZI3, ZI5, ZI7, other provinces by stage rule, growth loop |
| Later | ZI8 and neighbourhood levels by stage rule |

Acceptance for the first family (live site; each is a test or a command):

- [ ] `/custom/hoodies/<an Ontario municipality>` answers 200 with prices for 12, 50 and 100 units, delivery date and shipping cost to that place, at least 8 page-specific facts, Breadcrumb + Product (with real Offer) + FAQPage JSON-LD.
- [ ] A white-label host request for `/custom/...` answers 404, and its catalogue page carries the canonical to the Zillions page (e2e on a test reseller host).
- [ ] The second request for the same page shows `cf-cache-status: HIT` and the Worker log shows no render; a burst of 300 distinct uncached pages a minute with a crawler user agent stays inside the Worker CPU budget, gets 503 with Retry-After once the render queue is full, and a person's request in the same minute gets 200.
- [ ] A page below the gate answers 200 with `noindex, follow`, is absent from every sitemap file and the IndexNow queue, and no indexed page links to it (DB test plus linkcheck).
- [ ] A synonym URL answers 301 to its group page in one hop; the group page shows "Also searched as: ..."; a place (or chain, coin, country, role) in a switched-off set answers 404 with no database call in the log.
- [ ] Every sitemap file holds at most 50,000 URLs (place files 25,000); `/sitemap-priority-1.xml` is first in the index; 500 sampled sitemap URLs all answer 200, indexable and self-canonical (linkcheck).
- [ ] `kit.test.ts` over 10,000 sampled addresses: no unfilled slot, word counts in range, Flesch 50 or more, near-duplicates (similarity 0.5 or more) under 1%.
- [ ] A changed page is in the IndexNow queue within one tick; a mocked 429 pauses the queue until Retry-After.
- [ ] Search Console connected, sitemap index submitted, the 3-hourly sync fills the striking-distance list (shown empty with a plain reason until data exists).

Expansions are not new code: each later family is a term set, a route prefix and its data block, switched on by Program settings once its stage condition (section 3) holds.
