# @almash/kit/lens

The site's own page analytics, ported from the reference platform's Lens: where people click, rage clicks (three fast clicks
in one spot), dead clicks (a click on something that looks clickable and gets no answer), how far down they read, replays of a
page with the cursor, heat maps per page and screen size, where visits came from (AI answer engines named) and a Watch page
button on a live visitor. First-party only: no third-party script, no cookie (the tab id lives in sessionStorage).

Privacy rules (kept from the source):
- Recorded only after the visitor accepts analytics in the cookie notice (`consent()` in the recorder).
- Private links never leave: an address holding a key (`storedPath` in `track`) is refused even when no list names it, link
  addresses are taken out of page copies, and Back from a private page takes no copy. Every brand route that stores a page
  (visits, chat, errors, forms, games) passes it through `storedPath`, and referrers through `storedReferrer`.
- Public pages only: `lensSkip` refuses portals, account, sign-in, booking, pay, checkout, quote, request, contact and form
  pages; a brand adds its own private segments with `skip`.
- Nothing typed is read. The page copy is masked in the browser (inputs emptied, emails, phone numbers and long numbers
  hidden, no scripts) and cleaned again on the server before staff see it, inside a sandboxed frame without scripts.
- A signed-in person (the brand's `signedIn(req)`) keeps clicks and scrolling only: no page copy, never watched live.
- Each Watch start is in the audit log. Copies and clicks are deleted after the keep days (default 30).

## Wire it up

1. Migration: `sql/lens.sql.tmpl` after platform, signals and alerts. The tick calls `app.lens_housekeeping()` once an hour.
2. Recorder: in the public layout, a client component calls `startLens({ consent, skip })` from `@almash/kit/lens/recorder`
   once. `consent()` reads the cookie choice ("all"); the cookie notice dispatches `window.dispatchEvent(new Event('almash:consent'))`
   after a yes.
3. `/api/lens`: `export const { POST } = createLensIngest({ rpc, visitor, signedIn, skip })` from `@almash/kit/lens/server`,
   with the same daily visitor key as `/api/track`.
4. `/api/staff/lens`: `createLensStaff({ rpc, staff })` where `staff()` returns the signed-in Admin or Sales member as `{ id, aal }`; the database refuses an `aal` other than 'aal2'. The database lets in only active staff with role `admin` or `sales`, or the owner: a brand whose Sales role has another name maps it.
5. Pages: `<LensPanel admin />` on the Admin Lens page and `<LensPanel />` on the Sales visitors page; import
   `@almash/kit/lens/lens.css` once.
