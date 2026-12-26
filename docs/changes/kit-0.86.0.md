# Kit 0.86.0: pages people found stay in search, and a check of shared text (REQ-112)

- **Pages people found stay.** A brand keeps weak pages out of search with a gate. When a page that search already shows people falls under
  that gate, it disappears and its place is lost. `sql/seo-earned.sql.tmpl` remembers, for good, every page with a click, or with 5
  showings at average place 20 or better. A trigger on the Search Console table fills it, so the daily job needs no change.
  `earnedPages` in `@almash/kit/seo` gives the page and the sitemap that list from memory (10 minutes); when the database does not answer
  the last good list stays.
- **Shared text.** `almash-page-duplication <site>` opens pages of each kind with the page beside them and says how many of their
  three-word phrases both have. `--max=70` makes it a check, `--pairs=/a,/b` compares two pages.

## Steps for a brand

1. Take the tag in the site and in the app.
2. Next migration: `sql/seo-earned.sql.tmpl`, `{{GSC_PAGES}}` replaced with the brand's table (`app.gsc_page_totals`).
3. One module of its own: `earnedPages({ load: () => <call app.seo_earned_paths()> })`.
4. Where a page decides index or noindex: a page the gate would hide stays open when `await earned.has(path)`. Never for a page that is
   gone, private, moved, or a filter address. The sitemap adds the earned paths that still are such pages.
5. Run `almash-page-duplication` and `almash-image-audit` on the site and fix what they say.

The list stays empty until the brand's Search Console is connected.
