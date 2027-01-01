# supplier-quotes: prices of suppliers side by side

Staff list what they want to buy (a product, or work on one job), add each supplier's answer and see the prices beside each other. A PDF
or a pasted email fills in the form with plain code; the person checks it. The original file stays with the quote.

## Rules the database keeps

- A price read from a message counts only after a person has confirmed it. A changed price is confirmed again.
- "Lowest price" compares only confirmed quotes with the same currency and the same terms, still valid, with a smallest order we can meet.
  A price with freight never wins or loses against one without it.
- What is not known shows as "Not asked", what was asked as "No answer yet". Nothing is filled in by a guess.
- A quote is set aside, never deleted.

## What a business adds

1. Migration: the four hooks over its own tables, written BEFORE `sql/supplier-quotes.sql.tmpl`: `app.sourcing_may(role)` (who works with prices),
   `app.sourcing_known()` (its own suppliers, so nobody is typed twice), `app.sourcing_about(kind, ref)` (label and page of the order, job or run)
   and `app.sourcing_said(what, id, staff)` (its activity log). Then the staff door passes `sourcing`, `sourcing_file` (reads) and
   `sourcing_item_save`, `sourcing_supplier_save`, `sourcing_quote_save`, `sourcing_quote_confirm`, `sourcing_quote_aside` (writes) to
   `app.sourcing_door(name, p, staff, role)`.
2. `createSupplierQuotes({ door, store, isRefusal, crossSite })` from `supplier-quotes/server` behind one route,
   `/api/staff/supplier-quotes` (GET `?file=`, POST). The route checks who signed in; the database checks the role.
3. One staff page with `SupplierQuotes`, `sign-docs/sign-docs.css` and then `supplier-quotes/supplier-quotes.css`. Colours come from the brand's `--sd-*`.
   `words.buys`: `products`, `work` or `both`. `start` opens the form for one job or order.
4. `almash-vendor-pdfjs` before the build and `'wasm-unsafe-eval'` in the CSP of this page (as for `sign-docs`).
