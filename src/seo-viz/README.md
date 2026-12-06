# @almash/kit/seo-viz (REQ-081)

Every brand's SEO pages as a board of data cards (the owner, Dec 6: "very organized and aesthetic icons and info and graphs
and infographics with all of the data and the data points"; the pages had read as a wall of questions).

## Wire it up in a brand

1. Import the styles once where the SEO pages render (the page or the (site) layout): `import '@almash/kit/seo-viz/viz.css';`
   It reads the kit tokens. Set the brand's accent where needed: `.vz, .vz-faq { --vz-accent: var(--brand-600); }`.
2. Map the page's own data to sections. One section per topic the page already writes about (price, place, service,
   season, coverage, comparison). Every figure the text states goes in `stats` (mark the 3 to 8 most important `key: true`:
   they make the "At a glance" band). Use `chart` for ranked figures or a year series, `gauge` for a score out of a max,
   `swatches` for colours, `timeline` for dated items, `table` for rows, `links` for related pages. The text stays in
   `paras`: the first paragraph shows, the rest is under "Read more" (still in the HTML).
3. Render: `<VizBoard sections={sections} />` where the page's sections were, and `<VizFaq items={faq} />` as the last
   block before the footer links. Keep the FAQPage JSON-LD as it is.
4. Order of a page: hero (h1, lead, one action) > `VizBoard` > cards or listings > the brand's text blocks > `VizFaq` > links.

## Rules

- Never invent a figure for a tile: every value comes from the same data the paragraphs use.
- Headings stay h2 under the page's h1. Do not wrap the board in another heading level.
- Checked by screenshots at 375 and 1440 (no sideways scroll); layout has no unit test (REQ-079).
