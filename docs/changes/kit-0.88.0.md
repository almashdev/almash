# Kit 0.88.0: lists you can find things in, and calm work pages (REQ-112)

A business that only takes the new version changes nothing, except that What's new no longer opens by itself where something is under way, and the guide card folds to one line on another page.

- **`list`, `sql/list-sorts.sql.tmpl`.** Above every staff list of 8 rows or more: find in this list, a filter for each column like Status, Type or Source, and the sort, remembered per person on every device. Long lists open with 50 rows and Show more. A business wires its one Table.
- **`almash-density-rules`.** Fails on a long line under a heading, a wall of text, a long empty text, more than 4 tiles in a row or more than 8 cards on one page.
- **`almash-check-migrations`.** A new migration keeps its locks last: slow work after a lock on an existing table fails, unless the file says `-- locks-ok: <reason>`.
- **`whatsnew`.** Waits on offer, checkout, signing, payment, ID, handover and onboarding pages. `waitOn` adds more.
- **`client-error`.** `describeThrown` says what a thrown value that is no Error is; `withPart` adds the part of the site that failed. Both go into the message, so app.site_error keeps them.
- **`platform`, `heal`.** `tick` and `tickWithHeal` take the business's slug as their last argument and spread the jobs of every N minutes over the minutes. A job with a set time keeps it.

## Steps for a business

1. The next migration: `sql/list-sorts.sql.tmpl`, no placeholders. Add the two functions to the pinned list of `db/tests/02_security.sql` where there is one.
2. The Table, the staff layout (`SortPrefs`), `app/api/list-sort/route.ts` and `@almash/kit/list/list.css`: src/list/README.md. The sort and the filters are read from the columns. Pages with their own search or pages of rows say `list={{ tools: false }}`.
3. `almash-density-rules --update --init` once, then `almash-density-rules` in `npm run lint`. Shorten what it lists: the baseline only shrinks.
4. `tick(JOBS, now, 0, '<slug>')`, or the same last argument of `tickWithHeal`.
5. Where a browser error is sent: `describeThrown(e.reason)` for a rejected promise, and `withPart(message, stack, location.origin)` after `clientErrorKind`.
