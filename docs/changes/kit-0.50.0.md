# Kit 0.50.0: free and paid plans, personal pages (REQ-114, REQ-041)

- `@almash/kit/plans` with `sql/plans.sql.tmpl`: a free and a paid tier in one settings row, the first payment by pay link, renewals from the card on file, a refusal with retries and grace days, stopping, included plans, limits, `PlanPicker` and `PlanBadge`. A period is charged once whatever runs twice or crashes.
- `@almash/kit/personal-page` with `sql/personal-page.sql.tmpl`: one public page for a sales staff member or an owner, with an editor, a contact form that makes the person's own lead, Admin takedown, and an own domain on the paid plan.
- No brand changes until it adds the templates. Steps: docs/kit/plans.md.

Test: src/sql/tests/30_plans.sql, src/sql/tests/31_personal_page.sql, src/plans/plans.pg.test.ts, src/plans/plans.test.ts, src/personal-page/model.test.ts
