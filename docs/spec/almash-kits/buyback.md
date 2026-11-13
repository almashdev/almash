# BuyBack Program plan

## What it does
Used Apple device buyback at buybackprogram.ca. People sell iPhones (11 to 16 series), iPads, MacBooks and more for cash: an instant price estimator (device, model, condition, storage), a quote form, mail-in or drop-off, inspection, and payout. Businesses sell fleets of devices in bulk. The existing site is a v0-built Next.js app in `almashdev/buybackprogram.ca`: hero, estimator, how it works, lead and quote form, business and bulk sales, why us, reviews, FAQ, CTA and contact. Check everything against the repo first.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for any existing data to import).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Sales, Intake, Finance), Seller, Business seller. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens, phone first.
- Price table in the database; the estimator gives a real quote from it and saves it as a lead.
- Leads and signals: sell request and bulk enquiry capture from every form, unassigned-lead alerts, intent score from browsing.
- To-dos and alerts: auto-created follow-ups (quote not accepted, bulk enquiry to answer) that close themselves; alerts bell.
- Email and texts: outbox, templates, quiet hours, one-click unsubscribe, consent recorded for BuyBack only, every email in BuyBack's own brand.
- SEO including Search Console and IndexNow; model pages from the price table (programmatic pages in `SEO_PAGES.md`).
- CI and test suite: one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (leads, offers open, devices to inspect, To-dos, health + schema marker).

## Release 2+ (catalog items to adapt)
- Request/offer/booking -> sell request, one offer per request, offer expiry becomes a lead, accepted offer is a sale.
- Agreements and e-sign -> bill of sale with an ownership declaration, signed on screen.
- Identity verification -> seller ID check before payout, review queue, purge of ID images.
- Field handover with photos and checklists -> device intake and inspection: grade, IMEI or serial, lock status, photos, final offer.
- Stripe payments and statements -> payouts to sellers by e-Transfer with a payout ledger, approval limits and reconciliation (money goes out, not in).
- Customer portal -> seller portal: track the device, accept or decline the final offer, see the payout.
- Supply side (owners, suppliers) -> business sellers: application, device list import, bulk offer, pickup, payout statement.
- Reviews -> review requests after payout, reviews on every page (real only).
- Live chat with AI and auto-replies -> offer and shipping answers; never promise a price outside the table.
- Call helper and Quo phone/SMS -> caller popup with seller history.
- Writing kit and SEO page families -> sell, worth, condition, business and comparison pages.
- Email campaigns -> price-drop and "your device is worth less each month" reminders with consent.
- Referral partners -> optional, off by default.
- Not ported: anything tagged car-only; deposits, tolls, insurance and tracker features.
