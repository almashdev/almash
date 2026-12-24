# Kit 0.52.0: one Almash login for customers (REQ-114)

- New `@almash/kit/customer-login`: `customerLoginRoutes` (start, callback and the native app's finish), the button `@almash/kit/customer-login/button`, the words for a refusal. Steps per brand: docs/kit/customer-login.md.
- `sso/verify`: the checks every hub token shares are now one function (`openHubToken`), used by the staff and the customer verifier. Staff behaviour is the same; each refuses the other's token by its type.
- `sso/fake-hub`: signs customers in too (`customer`, `customerRedirects`, `customerRefusal`).
- `native-app/signin`: `startUrl` and `readReturn` take the customer path as a third argument.
- No SQL template changes. A brand that does not add the routes sees no change.

Tests: `src/customer-login/customer-login.test.ts`, `src/sso/sso.test.ts`.

# Kit 0.52.0: free and paid plans, personal pages (REQ-115, REQ-041)

- `@almash/kit/plans` with `sql/plans.sql.tmpl`: a free and a paid tier in one settings row, the first payment by pay link, renewals from the card on file, a refusal with retries and grace days, stopping, included plans, limits, `PlanPicker` and `PlanBadge`. A period is charged once whatever runs twice or crashes.
- `@almash/kit/personal-page` with `sql/personal-page.sql.tmpl`: one public page for a sales staff member or an owner, with an editor, a contact form that makes the person's own lead, Admin takedown, and an own domain on the paid plan.
- No brand changes until it adds the templates. Steps: docs/kit/plans.md.

Test: src/sql/tests/30_plans.sql, src/sql/tests/31_personal_page.sql, src/plans/plans.pg.test.ts, src/plans/plans.test.ts, src/personal-page/model.test.ts


# Kit 0.52.0: Reply channels on a phone (REQ-108, REQ-116)

- `reply-watch`: under 640 px each channel is a card. Before, the six columns broke words letter by letter.
