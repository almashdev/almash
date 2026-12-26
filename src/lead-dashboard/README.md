# @almash/kit/lead-dashboard

One dashboard for every way a person reaches the business (REQ-112): leads, requests, wins and revenue per source, the discount
games, a chart, and the ranges today, 7, 30, 90 days and all time.

1. Migration: first the brand's own `app.dash_leads`, `app.dash_wins` and `app.dash_plays` (their columns are at the top of
   `sql/lead-dashboard.sql.tmpl`), then the template with `{{TIMEZONE}}` filled. Revoke the three from every role and read
   `app.lead_dashboard` through the brand's door, for Admin and the roles that work leads.
2. Page: `<LeadDashboard d base words currency gameNames />` from `@almash/kit/lead-dashboard/view` on the leads page, with
   `@almash/kit/lead-dashboard/lead-dashboard.css`. Older copies of the same figures link here instead.
