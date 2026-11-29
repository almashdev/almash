# Ajar plan (ajar.rent)

## The name

**Ajar** works in two languages at once:

- **Arabic:** it comes from the root أ-ج-ر (ʾ-j-r), the root of renting and hiring. إيجار (*ījār*) means "rent" or "lease", أجر (*ajr*) means "fee, wage, reward", and مؤجّر (*muʾajjir*) is the person who rents something out. The name literally says what the marketplace does.
- **English:** a door left *ajar* is slightly open: an invitation in. Owners open up what they have to others, and renters find a way in without buying.

Use this on the site's About page and in the brand kit (short version for the footer or meta description: *"Ajar, from the Arabic for rent (إيجار): open the door to anything, for as long as you need it."*).


## What it does
Peer-to-peer marketplace to rent anything. People list items, others request to rent, both sides are protected by trust and safety rules.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for current state and data).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Support, Trust and Safety, Finance, Marketing), Lister, Renter. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens, phone first.
- Live updates without reload.
- Leads and signals: sign-up and enquiry capture, intent score, unassigned alerts.
- To-dos and alerts: auto-created tasks (listing to review, dispute open) that close themselves.
- Email and texts: outbox, templates, quiet hours, one-click unsubscribe, consent recorded for Ajar only.
- SEO including Search Console and IndexNow; pages per category and per city.
- CI and test suite: one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (new users, listings, bookings, disputes, To-dos, health + schema marker).

## Release 2+ (catalog items to adapt)
- Request/offer/booking -> rent request, lister accepts or offers, instant book option.
- Owner/supplier portal -> Lister portal: listings, calendar, earnings, statements.
- Photo capture and AI photo checks -> listing photo quality gates, cover photo choice.
- Image pipeline -> shrink and resize on upload.
- Stripe holds and payments -> deposit holds, pay links, refunds with guarded approvals.
- Payouts and automatic debit -> payouts to listers (Stripe Connect style; check against repo).
- Identity and licence capture -> ID verification for renters and listers.
- Agreements and e-sign -> rental terms accepted per booking.
- Deposits -> deposit guard, review queue, release rules.
- Refunds, chargebacks, claims -> damage claims and disputes (this is the trust and safety roadmap).
- Reviews -> two-way reviews with consent to publish.
- Account merge, suspension kills access, test accounts fenced -> trust and safety basics.
- Bot check, scraper guard, rate limits -> anti-abuse for public listings.
- Live chat with AI, auto-replies, unanswered tracker -> support.
- Messages between renter and lister -> in-app messaging with contact masking (check against repo).
- Search -> site search and filters.
- Rewards and loyalty -> repeat renter perks.
- Internationalisation -> Arabic and English (check against repo).
- Address autofill, calendar sync -> locations; availability calendar (calendar sync is adapt only).
- Not ported: anything tagged car-only (VIN, tolls, tracker, insurer sheets).
