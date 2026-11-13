# SEO strategy: programmatic pages for every Almash site

The owner's goal: a very large number of search pages for every Almash business, the way CarmaCars generates its place and vehicle pages. This file is the shared approach; each business's `docs/handoff/<slug>/SEO_PAGES.md` has its page families, counts, quality gate, files to copy and release placement.

## 1. The honest summary

- **Addressable is not indexed.** Multiplying real dimensions (service x variant x audience x modifier x place) gives every business a URL grammar of hundreds of millions to billions of valid addresses: about **18.8 billion** across the nine sites (table in section 7). CarmaCars reached 2.6 trillion addresses the same way (`ch/11-03-crawl-scope.md`).
- **Google indexes distinct, useful pages, not addresses.** Pages that only swap a place name or keyword are what Google's scaled content abuse policy targets; a manual action or a site-wide quality demotion hurts the whole domain, money pages included. So every page carries real data only that business has (prices, inventory, dates, distances, local statistics), and **a page enters the sitemap only when it passes a uniqueness gate**. Everything else renders for people with `noindex, follow` or answers 404.
- **Crawl capacity is the second ceiling.** Each app paces crawlers at 60 pages a minute (hub spec 10.4): at most about 2.6 million first fetches a month per site, and a new domain gets far less than that. Even a perfect 1 billion pages would take decades to crawl once. The sitemap therefore holds the gated set, priority first.
- **Start small and prove it.** Each business launches one family in its launch region (Ontario first, the CarmaCars decision of mig `2402`: "Keep it to every neighborhood in Ontario"), about 119,000 sitemap URLs across all nine sites, and expands family by family and region by region only when Search Console shows the previous stage indexed and earning impressions (the CarmaCars growth loop, section 5).

## 2. One machinery, copied once

CarmaCars already runs all of it (inventory section 13, "SEO end to end"). The Almash sites copy it into the kit once and configure it per business:

| Piece | CarmaCars | Almash home |
|---|---|---|
| Places gazetteer (country to neighbourhood) | `web/scripts/places/{build,load}.mjs`, `f/places/gazetteer.ts`, mig `0095`, `0108` | `@almash/kit/places` + hub job (section 3) |
| Terms, synonym groups, "Also searched as" | mig `0095`, `0098`, `0115`, `2402` D, `f/places/synonyms.ts` | `@almash/kit/seo-pages` SQL template `seo_terms` |
| One read per page | `public.place_hub` (mig `0095`, wrapped in `2402`) | template function `public.seo_page(family, term, place)` |
| Writing kit (variants by address hash, facts only) | `f/kit/engine.ts`, `lib/*`, `kit.test.ts` | `@almash/kit/seo-pages/kit` (engine); banks per business |
| Data depth sections | `f/seo/depth.ts`, mig `1100` | per business (its own data) |
| Quality gate | `place_quality_gate` (mig `0095`, off at CarmaCars) | `seo_page_score` in the template, **on** by default |
| Sitemaps at scale | `app/sitemap*`, `sitemap-files/*`, mig `0107`, `0109`, `0110`, `0124` | kit `seo/sitemap.ts` (`urlset`, `sitemapIndex`, `chunk` at 50,000) + file planner |
| IndexNow with back-off | `s/seo-job.ts`, mig `0097`, `0124`, `0220`, `1101`, `1103` | kit job |
| Search Console and growth loop | `f/seo/{gsc-sync,gsc-plan,coverage,actions-model}.ts`, mig `1860`, `2350`, `2640` | kit `seo/gsc-*`, `coverage.ts` (already there) + SQL template |
| Edge cache, stale copy, crawl scope, CPU guard | `l/edge/{page-cache,global-store,crawl-scope,bot-shield,scraper-guard}.ts`, mig `0533`, `1860` | the Worker entry (`web/custom-worker.ts`, as CarmaCars) + Cloudflare Cache Rule (section 4) |
| Copy checks and audits | `f/seo/{copy,copy-lint}.ts`, `scripts/check-seo-copy.mjs`, `web/tests/lint/{seo-audit,linkcheck}.mjs` | kit `seo/copy-lint.ts`, `audit.ts` (already there) |

Until the kit has `places` and `seo-pages` (SHARED_TODO item 15), the first business to need them (CleanGuys, AdRunners and Zillions ship a family in R1; by build order AdRunners is first) ports them under `src/lib/seo-pages-local/` and the kit takes that copy over, so the next business imports it.

## 3. The shared place set (one copy for every business)

**Sources (all licence-clean, the CarmaCars set plus the facts the Almash families need):**

| Source | What | Licence |
|---|---|---|
| GeoNames country files, admin codes, alternate names (IATA) | country, province/state, region, city, town, airports | CC BY 4.0 |
| OpenStreetMap place nodes (Geofabrik extracts) | neighbourhoods, suburbs, hamlets; POIs (schools, hospitals, venues, clubs, shops by type) | ODbL (attribution page `/place-data`) |
| US Census Gazetteer (places, counties, ZCTAs) | confirms US cities, ZIP areas | public domain |
| Statistics Canada Census 2021 (by dissemination area and FSA) and the FSA boundary file | dwellings by type and age, households, income bands, home languages; Canadian postal areas | Open Government Licence - Canada |
| Environment and Climate Change Canada climate normals | snowfall, rain days, freeze-thaw days by nearest station | Open Government Licence - Canada |
| GeoNames cities15000 | world tier: cities over 15,000 people (careers, travel, PiggyBank) | CC BY 4.0 |

**Planning sizes (the build's `counts.json` replaces them on first run):**

| Set | Places (incl. postal areas) |
|---|---|
| Canada + US | about 120,000 (Canada about 13,000 incl. 1,643 FSAs; US about 107,000 incl. about 33,800 ZCTAs, 3,143 counties, about 32,000 Census places, OpenStreetMap neighbourhoods) |
| Ontario | about 5,000 (444 municipalities, neighbourhoods, about 530 FSAs) |
| GTA | about 800 (25 municipalities, their neighbourhoods and FSAs) |
| World tier | 250 countries, about 26,000 cities |

**How there is one copy.** The hub runs the build once (`almash-places build`, a manual job run from the Almash server (the database host), never a scheduled GitHub workflow: hub spec D9), using the CarmaCars build rules unchanged (merge OpenStreetMap within 10 km for towns, 3 km for neighbourhoods; a small place inside a large city's radius becomes its neighbourhood; incorporated places never; integer ids, 4-byte lat/lng, about 230 bytes a place). It publishes a versioned release (`places-<yyyymmdd>`, checksummed) to hub storage: `geo.places`, `geo.place_regions`, `geo.place_neighbours` (6 nearest per place), `geo.place_facts` (the census and climate facts above, per place), `geo.pois` (by kind). Postgres cannot join across databases, so each business loads that same release into a read-only `geo` schema of its own database with `almash-places load --version <v>` (about 130 MB per copy, under 1 GB for seven sites on the 200 GB server); nobody edits a copy, and a business's pages never depend on another business's database. Region switches (`place_regions.is_enabled`) live in each business, not in the shared data: CleanGuys can switch the GTA on while Zillions has all of Ontario. PiggyBank (standalone) vendors the world tier into `src/kit/places`.

## 4. Serving: on demand, cached, capped

- **Never pre-built.** One dynamic route per family prefix, `generateStaticParams` empty, one SQL read per page; unknown or switched-off places and terms answer 404 in the Worker entry before the app renders.
- **Cache.** Cloudflare (free plan) Cache Rule per programmatic prefix, origin `Cache-Control: public, max-age=600, s-maxage=86400, stale-while-revalidate=604800` (the CarmaCars `PROGRAMMATIC_CC`); behind it the Worker's page store (OpenNext KV and R2 cache plus the data-centre copy of `custom-worker.ts`, 30 days) and the CarmaCars stale-on-error copy (7 days). Only plain GETs without query string, session or Set-Cookie are cached.
- **Cost guards (CarmaCars as built, on Workers).** At most a few concurrent programmatic renders per Worker isolate (crawlers past the limit get 503 with Retry-After, people wait); crawlers paced at 60 pages a minute (`CRAWL_RL` rate-limit binding); from 70% of the Worker CPU-time budget over 15 minutes, or 70% of the month's render budget, crawlers get 503 `Retry-After: 86400` on programmatic paths (the CarmaCars 70% guard of `ch/11-03-crawl-scope.md` and the degrade-to-saved-copy of mig `1860`); `search_scope` Full or Core switches what crawlers may fetch without a deploy. Heavy facts are precomputed (shared `geo.place_facts`, the business's `seo_place_stats`, a `public_read_cache` as in mig `0533`), so a render is one indexed read and a template fill (CarmaCars writing kit: about 0.25 ms warm).
- **Sitemaps.** Index at `/sitemap.xml`, files at the root, at most 50,000 URLs per file (place files 25,000 by id range, priority files 10,000), `/sitemap-priority-1.xml` first, `/sitemap-index-<n>.xml` past 50,000 files, precomputed and cached an hour, gated URLs only, honest `lastmod`.
- **IndexNow.** Changed pages first, then a sweep of gated sitemap URLs, CarmaCars back-off rules, daily ceiling 10,000 for a new domain.
- **Linking.** Hub to spoke and back, breadcrumbs, 6 nearby gated places, related services from real co-purchases, no page deeper than 4 clicks; links only to gated pages.
- **Canonicals.** Synonyms 301 to the group (one hop) and are listed on the page as "Also searched as"; "near me", "best", "cheap" style modifiers are synonyms, not pages; a variant page is its own canonical only when its data differs from the base page, otherwise it 301s; query strings never change the canonical.

## 5. Quality gate and growth loop (shared rules)

1. At least 8 page-specific facts (6 for Almash careers), none shared by every sibling.
2. The business's reality check: inventory near the place (Ajar 3 listings, Boook 3 properties), an operating fact (CleanGuys crew radius, AdRunners a run with open slots), a price from the pricing engine (Zillions), a live data feed (TokenRocket), transaction evidence and issuer-approved facts (PiggyBank), an open role (Almash).
3. Writing kit text 250 to 600 words from the page's facts; near-duplicates (MinHash, five-word shingles) under 1% at similarity 0.5 over 10,000 sampled addresses, the CarmaCars `kit.test.ts` bar.
4. No dead end: 3 or more gated links out and a working action.

Pass: indexed, in the sitemap and IndexNow, linked. Fail: `noindex, follow`, out of every sitemap, not linked. Off: 404. Synonym: 301.

Growth loop (CarmaCars mig `1860`, `2350`, `2640`): Search Console sync every 3 hours; striking distance (position 5 to 30, 100+ impressions) and low CTR (under 1.0%, 100+ impressions) pages are rewritten from their facts, up to 5 a day; not-indexed pages re-sent on a growing schedule; coverage counted by bucket. Expand a family or region only when the previous stage has 60% or more of its sitemap indexed, "Crawled, currently not indexed" under 30%, impressions growing 4 weeks in a row, and no manual action. A family under 20% indexed after 8 weeks has its lowest-scoring half set to noindex while its data is improved.

## 6. Cross-linking between Almash sites (no link farms)

Links between sites one company owns are fine when they help a reader; thousands of templated cross-domain links are a link scheme. Rules for every Almash site (PiggyBank takes no part: it is standalone and links to none of them):

1. **Programmatic pages carry no links to other Almash sites**, except the one footer line "An Almash company" linking to almash.ca. No "our other brands in <place>" blocks.
2. **Relationship by markup, not links:** each site's Organization JSON-LD names `parentOrganization` Almash (almash.ca names the brands as `subOrganization`).
3. **Hand-made pages only** (About, a guide, a careers role) may link a sister brand where a reader would want it (a Boook stay guide linking Ajar for gear rental), at most one such link per page, anchor = the brand's name, never a keyword anchor.
4. **almash.ca `/companies/in/<place>`** links each brand's own gated page for that place, anchor = the brand name, only where 2 or more brands are indexable there (Almash SEO_PAGES.md AL2).
5. **Careers:** only almash.ca carries JobPosting markup for a role; each brand's `/careers` lists its roles without markup and links to the almash.ca role (one posting per job).
6. **No shared content:** a page's text and data are never reused on a sister site; Zillions white-label hosts never serve the programmatic families and canonical their catalogue to Zillions.
7. Separate Search Console properties, IndexNow keys and sitemaps per domain; no sitemap lists another domain's URLs.

## 7. Totals per business

Counts are computed from the dimension sizes in each SEO_PAGES.md (planning place sizes of section 3). "Launch sitemap" is the stage 1 slice; for Ajar and Boook it is the addressable slice, of which only inventory-gated pages enter the sitemap.

| Business | Families | Addressable URLs (all regions on) | Ontario | GTA | Launch sitemap (stage 1) | First family ships in |
|---|---|---|---|---|---|---|
| almash | AL1 role, AL1b role x applicant place, AL2 companies in place | 435,012 | n/a | n/a | 52 | R1 |
| zillions | ZI1 to ZI8 (product, decoration, audience, modifier x place; blank styles; cost; shipping; comparisons) | 8,460,740,400 | 353,125,400 | 57,021,200 | 19,324 | R1 |
| cleanguys | CG1 to CG8 (service, property type, modifier, commercial industry, cost, comparisons x place) | 646,800,000 | 26,950,000 | 4,312,000 | 24,750 | R1 |
| adrunners | AR1 to AR7 (service, advertiser type, modifier, quantity cost, comparisons x area) | 2,395,440,000 | 99,810,000 | 15,969,600 | 10,200 | R1 |
| tokenrocket | TR1 to TR7 (service x chain x token type x audience, cost, comparisons, how-to, country layer kept noindex) | 301,661,370 | n/a | n/a | 745 | R2 |
| ajar | AJ1 to AJ8 (item, category, modifier, occasion, model x place; earn; rent vs buy; alternatives) | 5,658,623,000 | 235,798,000 | 37,747,000 | 20,260 (gated) | R1 |
| boook | BO1 to BO9 (type, stay length, amenity, bedrooms, purpose, season x place; near POI; alternatives) | 1,038,050,000 | 44,450,000 | 8,162,000 | 22,200 (gated) | R1 |
| piggybank | PB1 to PB8 (coin, network, merchant, category, country, travel city; comparisons; top-up) | 261,711,280 | n/a | n/a | 1,780 | R1 |
| buyback | BB1 to BB8 (sell model, model x condition, device type, business industry x device type, business x place; worth, comparisons, how-to) | 11,928,518 | 4,592,518 | 741,118 | 19,428 (gated by a current offer price) | R1 |
| **All nine** | | **18,775,389,580** | | | **118,739** | |

Where the billions are: Zillions (audience x every ship-to place), Ajar (item models and modifiers x every place) and AdRunners (advertiser type x every area). TokenRocket, PiggyBank and Almash are not local businesses, so they have no place multiplier worth the name, and their documents say plainly that they are in the hundreds of millions or less. For the local businesses, regions they do not serve stay switched off (404), so the URLs they can truthfully publish are the Ontario or GTA columns, and the indexed set will be a small, growing fraction of those.

## 8. What no Almash site does

- No page for a place the business cannot serve or ship to (CleanGuys and AdRunners outside their crews and distributors).
- No sentence that is not backed by a fact on the page; no invented prices, reviews, ratings, counts or photos; no AggregateRating without real own reviews.
- No AI text generated at render time; text comes from the writing kit (facts in, fixed variants out) or from the checked batch writer of `docs/seo-batches.md`.
- No doorway pages: every indexed page has a working action and different data from its siblings.
- No cloaking: crawlers and people get the same page (the crawler guard only refuses or delays, it never serves different content).
- No competitor claims: alternative and comparison pages name the other company only as what was searched, say we are not affiliated, and show only our own figures (CarmaCars mig `0522`).
