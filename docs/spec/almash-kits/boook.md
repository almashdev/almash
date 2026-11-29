# Boook plan (boook.ca)

## What it does
Property rental site. Guests find a property, request dates, get an offer, sign and pay.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for current state and data).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Sales, Guest support, Operations, Finance), Property owner, Guest. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens, phone first.
- Live updates without reload.
- Leads and signals: stay enquiries from every form, unassigned-lead alerts, intent score.
- To-dos and alerts: auto-created tasks (unanswered request, check-in tomorrow) that close themselves.
- Email and texts: outbox, templates, quiet hours, one-click unsubscribe, consent recorded for Boook only.
- SEO including Search Console and IndexNow; pages per city, area and property type.
- CI and test suite: one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (leads, bookings, check-ins, To-dos, health + schema marker).

## Release 2+ (catalog items to adapt)
- Request/offer/booking -> stay request, one offer per request, expiry becomes lead, instant book.
- Customer portal -> Guest portal: stay status, payment, agreement, check-in info.
- Owner portal and pipeline -> Property owner portal and onboarding of new properties.
- Per-owner agreements -> owner terms per property.
- Cancellation tiers and non-refundable windows -> stay cancellation rules.
- Lead-time and partner pricing -> nightly rates, length-of-stay and last-minute pricing.
- Tax rules -> accommodation tax and HST.
- Stripe holds and payments -> damage deposit holds, pay links, one-card charge.
- Deposits -> release rules after check-out.
- Agreements and e-sign -> rental agreement signing, house rules acceptance.
- Calendar sync with external platforms -> two-way sync with listing sites to stop double bookings (adapt; check against repo).
- Channel API / OTA -> feed to distribution partners.
- Field jobs with photos and checklists -> cleaning and turnover jobs, check-in/out condition photos.
- Maintenance tracker -> property maintenance.
- Statements and payouts -> owner statements and payouts.
- Reviews -> guest reviews on every page.
- Add-ons -> early check-in, cleaning, extras.
- Wallet/calendar add -> add stay to calendar.
- Live chat with AI and auto-replies -> guest questions.
- Photo pipeline -> property photos, cover choice.
- Not ported: anything tagged car-only.
