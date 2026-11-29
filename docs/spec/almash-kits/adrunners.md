# AdRunners plan

## What it does
Sells flyer and door-hanger ad slots to local advertisers, with bundles. Advertisers pick an area and a slot, pay, and AdRunners prints and delivers.

## Release 1 on the new platform (base layer)
- Own database on the Almash server (check against repo for existing slots, areas and customers to import).
- Staff sign-in through the Almash hub, two-step sign-in for staff.
- Roles: Admin, staff functions (Sales, Operations, Finance), Distributor, Advertiser. Row-level security on every table.
- Audit log and per-person activity view.
- Design system: shared UI kit and tokens, phone first.
- Live updates without reload.
- Leads and signals: advertiser enquiries from every form, unassigned-lead alerts, intent score.
- To-dos and alerts: auto-created tasks (slot sold but artwork missing, run due) that close themselves.
- Email and texts: outbox, templates, quiet hours, one-click unsubscribe, consent recorded for AdRunners only.
- SEO including Search Console and IndexNow; pages per area and per business type.
- CI and test suite: one combined run per release, post-deploy live check.
- Hub contract: internal API for the Almash portal (leads, slots sold, runs due, To-dos, health + schema marker).

## Release 2+ (catalog items to adapt)
- Request/offer/booking -> slot request, quote, booking of a run date.
- Add-ons and promo codes -> bundles (multi-area, multi-month, flyer plus door-hanger) and promo codes.
- Lead-time and partner pricing -> price by area size, volume and how close the run date is.
- Stripe payments -> pay link, deposits, saved card for repeat advertisers.
- Invoices and statements -> advertiser invoices; distributor statements.
- Agreements and e-sign -> advertising terms and sign-off on proof.
- Document store and photo checks -> artwork upload, proof approval, file checks (size, resolution).
- Cover/flyer generation -> proof mockups from the advertiser's text and logo.
- Field/job portal -> Distributor portal: assigned routes, photo proof of drops, checklist, pay.
- Payroll, field pay -> distributor pay per drop.
- Partners and referral program -> referral partners and agencies with commission rates.
- Reviews -> review requests after a run; results page per advertiser.
- Live chat with AI and auto-replies -> slot availability and pricing answers.
- Email campaigns -> advertiser reactivation and next-run reminders.
- Reminders -> run date and artwork deadline reminders.
- Maintenance/overdue tracker -> overdue artwork and unfinished runs.
- Address autofill -> service areas and route building.
- Not ported: anything tagged car-only.
