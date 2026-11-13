# TokenRocket plan

## What it does
Web3 brand (token launch and growth services). Public marketing site, enquiry intake and client work. Exact current offer and site: check against repo.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for what exists today).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Sales, Delivery, Finance), Client. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens, phone first.
- Live updates without reload.
- Leads and signals: enquiry capture from every form, unassigned-lead alerts, intent score.
- To-dos and alerts: auto-created follow-ups that close themselves; alerts bell.
- Email and texts: outbox, templates, quiet hours, one-click unsubscribe, consent recorded for TokenRocket only.
- SEO including Search Console and IndexNow; content pages and structured data.
- CI and test suite: one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (leads, To-dos, health + schema marker).

## Release 2+ (catalog items to adapt)
- Leads and the whole person view -> pipeline of project enquiries with history.
- Request/offer/booking -> service request, proposal, accept.
- Agreements and e-sign -> service agreements and statements of work.
- Stripe payments -> card payments; crypto payment option is new (check against repo).
- Invoices and statements -> client invoices and monthly statements.
- Client portal -> project status, deliverables, documents, messages.
- Document store -> contracts, deliverables, reports.
- Writing kit and SEO page families -> content and landing pages for topics and services.
- Social scheduler -> scheduled posts and short videos.
- Email campaigns and weekly digests -> newsletters and updates with consent per business.
- Partners and referral program -> referral partners with commission rates.
- Reviews -> testimonials on every page.
- Live chat with AI and auto-replies -> enquiry answers across channels.
- Usage guard and AI budget guard -> cap AI and server usage.
- Cookie consent -> recorded choice.
- Compliance gate for restricted regions -> new, check against repo.
- Not ported: anything tagged car-only.
