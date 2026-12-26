# kit browse (REQ-125)

One list with filters, for a site and its app. The brand's server reads the address, filters, counts and pages; the kit draws the filters and keeps them in the address.

1. Server: `const state = readState(['type', 'home', 'beds', ...], await searchParams)`; read the list and the counts with it. `open` holds the filters whose "has not told us" places stay in the list; `sort` and `page` are read too. Check every value: the address is the visitor's.
2. Page: build `Filter[]` (kinds `one`, `many`, `range`, `dates`, `text`, `flag`). A choice's `n` is the count with the other filters applied; a choice with 0 is hidden. `untold` is how many never gave that fact: never guess it. One `one` filter with `lead: true` becomes the row of categories.
3. `<Browse path="/book" filters state sorts total page pages noun={['place', 'places']}>{cards}</Browse>` from `@almash/kit/browse/Browse`, and `@almash/kit/browse/browse.css` once. Below 1000px the filters are a full-screen sheet. Every category, page and removable filter is a real link.
4. App: `<BrowseFilters>` from `@almash/kit/native-app/Browse` takes the same `Filter[]` and state; pass the brand's date field as `date`.

A page of filters is one page for a search engine: give it a canonical without the query (keep `type` if each category has its own words).

The order (REQ-129) is one for every brand: `sql/feed-order.sql.tmpl` (`app.feed_score`, `app.feed_step`) in a migration of the brand, and `SORT_WORDS` for the words of the choices. Nearest first, sellers and kinds take turns, a price and a real photo count.
