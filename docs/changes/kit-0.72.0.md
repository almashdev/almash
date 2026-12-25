# Kit 0.72.0: seen numbers, background uploads, pay pages (REQ-112)

- **`alerts/seen`, `sql/alert-seen.sql.tmpl`.** Unread numbers clear for every staff member once somebody opened the thing. A new event counts again.
- **`uploads`, `sql/uploads.sql.tmpl`.** Many photos at once, on the website and in the app, sent in the background with a tray that shows progress and tries again. Nothing changes for a brand until it switches an upload place: src/uploads/README.md.
- **`payments`.** `renewedIntent` and `payLinkNow`: a pay link opened again takes the payment. `useAirwallexCard`, `cardTroubleAlert` and `payLinkTrouble`: an empty card form says so and staff get one To do a payment.
- **Site template.** Only `/auth/v1/health` of the sign-in service is public.
- **Checks.** `almash-image-audit`, and the lint rule that stops server code from reading a value exported by a client file.

What a brand does: take the version, then copy `alert-seen.sql.tmpl` into its next migration. The rest is taken one piece at a time.
