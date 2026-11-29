# Zillions plan

## What it does
Custom merch platform. Customers design and order custom products. Suppliers have their own logins to take and fulfil orders. Brands can get a full white-label site of their own. Today: Shopify plus custom SaaS pieces (check against repo).

## Release 1 on the new platform (base layer)
- Move to its own database on the Almash server (migrate from current stores; check against repo for what lives in Shopify vs the SaaS DB).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Sales, Support, Production, Finance), Supplier, White-label brand owner, Customer. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens for the public site and all portals, phone first.
- Live updates without reload on lists, detail pages and the alerts bell.
- Leads and signals: capture from every form, unassigned-lead alerts, browsing intent score.
- To-dos and alerts: auto-created tasks that close when the condition clears; alerts bell and rules per role.
- Email and texts: outbox, catalogue, templates, quiet hours, one-click unsubscribe, consent recorded for Zillions only.
- SEO including Search Console and IndexNow, sitemaps, structured data.
- CI and test suite: migrations check, DB tests, unit, e2e at 375 and 1440, copy check, one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (leads, To-dos, order counts, health + schema marker).

## Release 2+ (catalog items to adapt)
- Owner/supplier portal and pipeline -> Supplier portal: supplier applications, onboarding steps, per-supplier agreements and terms, supplier logins.
- Partners and referral program -> white-label brand partners and referral links with commission rates.
- Request/offer/booking -> quote request, staff quote, customer approval, order.
- Stripe payments and holds -> order payments, deposits on bulk orders, pay links, refunds with guarded approvals.
- Agreements and e-sign -> supplier agreements, white-label site terms, artwork approval sign-off.
- Invoices, statements, payouts -> supplier statements and payouts, customer invoices (check against repo for current supplier payment flow).
- Field jobs with photos and checklists -> production and quality checks with photo proof at the supplier.
- Photo capture and AI photo checks -> artwork and proof checks, mockup generation.
- Document store -> artwork files, proofs, supplier documents.
- Add-ons and promo codes -> product options, bulk discounts, promo codes.
- Tax rules -> tax and shipping rules by region.
- Public API access / connector auth -> supplier and white-label API with bearer tokens and rate limits.
- Reviews -> review requests after delivery.
- Live chat with AI and auto-replies -> order status and FAQ answers on every channel.
- Staff portal pages by role, Program settings, Academy and guides, shifts and payroll -> as needed per role.
- Usage guard, backups with restore test, self-heal, health probes -> ops layer.
- Email campaigns and weekly digests -> marketing campaigns with per-campaign switch.
- Social scheduler -> product and brand posts.
- Integration adapters with fakes -> one adapter per supplier or shipping service (check against repo).
- Not ported: anything tagged car-only (VIN, handover, tolls, tracker, insurer sheets).
