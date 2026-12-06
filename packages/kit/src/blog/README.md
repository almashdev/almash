# @almash/kit/blog (REQ-085)

The quiet blog: `/notes` on each brand, in no menu, crawlable, in its own sitemap. Posts explain how the business works and
may link other Almash businesses by the rules below. Build once here; a brand only configures it.

## What a brand writes
1. `src/blog/config.ts`: a `BlogConfig` (brand name, origin, `basePath: '/notes'`, 2 or 3 `personas`, 20+ `topics` each with `facts`, `targets` = the other businesses it may link, `bannedTerms`).
2. Migration: `sql/blog.sql.tmpl` (after platform). A store: `pgBlogStore(query)` with the brand's own query function.
3. Routes: `/notes` (`BlogIndex`, `indexMeta`), `/notes/[slug]` (`BlogPostView`, `postMeta`, 404 when missing or a draft), `/sitemap-notes.xml` (`blogSitemap`), `blog.css` once. Add `/notes` to robots allow and the sitemap index. One quiet footer link; never the menu.
4. Seeds: `content/blog/<slug>.md` with front matter (title, description, topic, persona, tags, date). `syncSeeds(store, dir)` from `@almash/kit/blog/seed-fs` runs on the minute tick.
5. Pipeline: on the daily tick call `writeNextPost({ cfg, store, ask })` with `ask` on the server's own model (`ollamaChat` from `@almash/kit/chat` with `POST_SCHEMA`). No paid AI API.
6. A test that runs `lintPost` over every seed (`seed.test.ts` pattern in each brand).

## Rules the code enforces
- Voice: banned machine words (`AI_WORDS`), no long dashes, 450 to 1500 words, mixed sentence lengths, contractions, 2 to 5 specific headings, no summary ending, at most 2 questions, numbers only from the topic's facts, no first-person testimonials, each post differs from the brand's other posts (5-word runs under 10%).
- Links (Google reads templated links between commonly owned sites as a link scheme): `linkBudget` (30% none, 30% one, 25% two, 15% three), `planLinks` (only businesses sharing a topic tag, least linked first), once per business per post, descriptive anchors, an anchor at most twice per business, links inside sentences, nothing but the planned businesses. Pages render no link blocks.
- Never PiggyBank. Never the supply side of CleanGuys, BuyBack or Zillions (put those words in `bannedTerms`).
- Byline is the team (`Persona.byline`). A persona is a voice, not an invented person: no biography, photo or credentials.
