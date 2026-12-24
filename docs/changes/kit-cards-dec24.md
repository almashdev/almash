# Kit: card payments that will not open, and phone apps that never close on an error (REQ-112)

- New `card-refused.sql.tmpl` and `cardRefusedAlert`: when Airwallex refuses to open a payment, the Admins and Finance get an urgent alert and a To do with the reference and the reason, at most once every 30 minutes a reference, and the Admins an email in the brand's template.
- The Airwallex adapter recovers a used request id, opens a new payment when the amount changed, never uses a customer id on file, and names the saved card in both fields the API versions read.
- A card form that fails to open or finish reports `card form: ...` to the site's error list. The security policy allows the form's log, device check and Apple Pay hosts, only on a site with Airwallex on.
- Native apps: `startErrorReports`, `ScreenGuard`, `Part` and the `almash-native-words` check. The view screen and the portal shell are guarded already.
- A brand adds the SQL as its own migration and wires `onRefused`; its app adds the guard and the check. Nothing changes until then, except the adapter, the policy and the form reports.

Test: src/payments/card-refused.test.ts, src/sql/tests/31_card_refused.sql, src/security/security.test.ts, src/client-error/client-error.test.ts, src/native-app/report-error.test.ts
