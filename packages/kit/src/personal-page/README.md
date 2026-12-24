# @almash/kit/personal-page

One public page for a sales staff member or a self-managed owner (REQ-041, REQ-115), at `/p/<handle>`: name, headline, photo, a few lines
of plain text, the items they show and a contact form. Free: on the brand's address with the "Powered by" line, items up to the plan's
limit. Paid (kit/plans): also on the person's own domain, no such line, no limit.

## Wire it up

1. Migration: `sql/personal-page.sql.tmpl` after `plans.sql.tmpl` and `signals.sql.tmpl`. Replace the hooks the brand needs, same signatures:
   `app.page_owner_ok(uuid)` (which owners may have a page: the default says none, so a brand with owners must replace it),
   `app.page_items_ok(uuid, text[])` (these items are this person's own live listings, or services the brand sells),
   `app.page_lead_new(app.personal_page, jsonb)` (the brand's lead table). Put the brand's own handles and names in `app.plan_setting`
   `page.reserved` and `page.blocked_words`.
2. Public route `/p/[handle]`: `app.page_public({handle})`, 404 on null, the item ids turned into cards, `<PersonalPage />` with
   `personal-page/personal-page.css` and `plans/plans.css`. Its canonical address is the own domain when `domain` is set.
   Set the `pageRefCookie(handle)` cookie.
3. Its form action: the brand's bot check, then `app.page_lead({handle, name, email, phone, message, visitor, rate_key})`, where `rate_key` is a
   hash of the visitor's address. A staff page's lead is given to that person.
4. Bookings and signups made after a visit: `app.page_ref(readPageRef(cookie))` says whose page it was. Give that to the brand's present
   referral or commission function; this module pays nothing by itself.
5. Editor in the staff or owner portal: `app.page_get(subject)`, `<PersonalPageEditor />`. Its action checks that the session is `subject`,
   then `do`: `save` is `app.page_save`, `publish` and `unpublish` are `app.page_publish`, `domain` is `app.page_domain_set`. `kind` comes from the portal the
   person is signed in to, never from the form. The photo goes through kit storage as `pages/<subject>/<name>`; pass `photo_key` only when a new
   photo was stored (left out, the present one stays; `app.page_photo_ok` refuses any other folder).
6. Own domains: the tick calls `checkPageDomains(db, resolveTxt)`. The middleware shows the page when `app.page_public({host})` answers.
   `/internal/tls-allowed` answers 200 with the body `ok` for `app.page_host_allowed(host)` as well. The server needs docs/kit/plans.md.
7. Admin: `app.page_list()` and `app.page_takedown(staff, {handle, reason})` (or `subject`). Suspending a staff member hides the page at once.

## Brands

- Boook: owners (`kind` `owner`, items = their live homes) and sales staff. `/r/[code]` stays; step 4 gives the visit to the same partner
  functions.
- CleanGuys: sales staff (items = services). Subcontractors have their own site already and do not need a page.
- Zillions: sales staff (items = products). Print shops have storefronts already.
- Ajar and BuyBack: sales staff, when they ask for it.
- CarmaCars has its own code base: the same tables and rules, `kind` `staff` and self-managed `owner`, items = their cars.
