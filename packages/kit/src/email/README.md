# @almash/kit/email
SES v2 over fetch (SigV4), SNS bounce and complaint webhook verification, combining several emails into one, and the outbox runner.

Routing (decision 0002, changed Dec 5 2026 by the owner): every message has a category, and every category (`transactional`, `booking`, `payment`, `account`, `staff`, `owner`, `order`, `marketing`) goes through Amazon SES. There is one provider: no Resend, never Cloudflare Email.
- A row with no category, or an unknown one, is failed and not sent. `defineTemplates({ key: { category, subject } })` refuses a template catalogue with a missing category when the module loads.
- Mail waits in the outbox when SES cannot send (no keys, switch off, over the daily cap, resting).
- Unsubscribed people never get marketing and still get transactional mail; a bounce or complaint stops everything. Pass `unsubscribed` and `suppressed` to `runOutbox`; the database also suppresses such rows as they are queued (`app.notification_outbox_guard`) and refuses a marketing row marked as sent by SES.
- `OutboxState.mayLeave(id)` is asked for each marketing email right before it is sent: false takes it out, an error leaves it for the next run. Outreach uses it (`app.outreach_claim`).
- Daily caps, quiet hours for marketing, List-Unsubscribe one click, retry backoff (1, 5, 30 minutes, then 6 hours, 6 attempts).

Wire up:
- `app.notification_outbox` and `app.email_suppression` (sql/platform.sql.tmpl; a database made before 0.1.2 takes sql/upgrade-email-routing.sql.tmpl as its next migration).
- The minute tick (`platform/tick.ts`) loads due rows, calls `runOutbox`, writes the outcomes back (`provider` is `ses`; `resend` stays legal only for rows sent before 0.3.0).
- `/api/webhooks/ses` verifies with `verifySns` and calls `app.email_suppress(address, 'bounce' | 'complaint')`; the unsubscribe route calls `app.email_suppress(address)`.
- Env: `AWS_*` keys for the business's IAM user, `SES_CONFIGURATION_SET`; the business's daily cap as a setting. Upgrading from 0.2: apply sql/upgrade-email-ses-only.sql.tmpl as the next migration and remove the Resend state fields and key.
Emails that go as one (combine.ts): put `CONTENT_START` and `CONTENT_END` around the heading and body of the layout, and pass every rendered email through `markTogether(html, code, category, alone)`. `runOutbox` joins marked emails to the same person from the same sender when they are due in one run and reports the same outcome for each. A brand with its own sending loop calls `joinDue`. Kept apart always: `standsAlone(code, category)`, plus the codes a brand names in `alone`.

Email a lead from the site: sql/lead-email.sql.tmpl (the brand writes `app.lead_email_to`, `_put` and `_done` over its own tables first), `sendLeadEmail` in a server action for a signed-in member of staff, and `LeadEmailBox` (`@almash/kit/ui/lead-email-box`, styles `@almash/kit/ui/lead-email.css`) in place of the mailto link. Leave `lead_email` out of a generic action list: its html must come from the server. A lead who left no address: sql/lead-email-add.sql.tmpl (the brand writes `app.lead_email_added` first), `addLeadEmail` in a server action, and the box's `add` prop shows the field when `to` is empty.
