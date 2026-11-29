# CleanGuys plan

## What it does
Exterior property maintenance for residential and commercial clients in the GTA. Clients request quotes, accept them, and get jobs done by crews.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for any existing data to import).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Sales, Dispatch, Finance), Crew, Client. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens, phone first (crews work from phones).
- Live updates without reload.
- Leads and signals: quote-request capture from every form, unassigned-lead alerts, intent score from browsing.
- To-dos and alerts: auto-created tasks (follow up quote, unscheduled job) that close themselves; alerts bell.
- Email and texts: outbox, templates, quiet hours, one-click unsubscribe, consent recorded for CleanGuys only.
- SEO including Search Console and IndexNow; landing pages per service and per GTA city.
- CI and test suite: one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (leads, quotes open, jobs today, To-dos, health + schema marker).

## Release 2+ (catalog items to adapt)
- Request/offer/booking -> quote request, one quote per request, quote expiry becomes a lead, accept and schedule.
- Field/job portal -> Crew portal: large-tap job app with photos, checklists, pay.
- Field jobs with photos and checklists -> before/after photos and a checklist per service type.
- Shifts, schedules, clock in/out -> crew schedules and clock in/out.
- Payroll and role KPIs, field pay -> crew pay and per-crew KPIs.
- Stripe payments -> deposits and pay links for jobs; saved card for recurring clients.
- Invoices and statements -> client invoices and commercial monthly statements.
- Agreements and e-sign -> service agreements and recurring contracts.
- Recurring work -> scheduled recurring jobs (new build, modelled on reminders and scheduled jobs; check against repo).
- Reviews -> review requests after each job, reviews on every page.
- Live chat with AI and auto-replies -> quote questions and scheduling answers.
- Call helper and Quo phone/SMS -> caller popup with client history.
- Visitors live map and signals -> where leads come from across the GTA.
- Address autofill -> every address field, service-area check.
- Tax rules -> HST on services.
- Add-ons and promo codes -> add-on services and seasonal promos.
- Weather-driven rescheduling -> new, not in catalog.
- Email campaigns, social scheduler -> seasonal campaigns (snow, leaves, spring cleanup).
- Hiring with AI interviews -> crew hiring.
- Academy and guides -> crew training.
- Not ported: anything tagged car-only.
