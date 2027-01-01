# Kit 0.121.0: one inbox for staff (REQ-150)

- `inbox`: one conversation for each person over chat, email, texts, calls and forms, and one history for each customer. Who waits is on top. See `src/inbox/README.md`.
- `sql/inbox.sql.tmpl`: the view, the few columns that were missing (link, assigned to, done, read) and the hooks a business fills.
- `mail-in` `takeMail` passes `in_reply_to`, so an answer finds the email it answers.
- The email box for leads also writes to a customer: the id is `inbox:<conversation or customer>` in place of a lead.
- `sql/mail-answer.sql.tmpl` adds its columns only when they are missing, so both templates fit one database.

A brand's steps:

1. Next migration: `patch-fn`, `inbound-mail` when it has none, the two `_mail_` hooks, `inbox` (`{{LEAD_TABLE}}`, `{{STAFF_TABLE}}`, `{{INBOX_URL}}`), then its own hooks, and last `select app.inbox_start();`: conversations older than 7 days do not wait on the first day. It needs `chat`, `reply-watch` and the lead emails before it.
2. In the same migration: two door lines (`inbox_read`, `inbox_do`), the menu number (only where the menu asks for it, not in the glance), `inbox_moved` at the start of a merge and `inbox_forget` in the deletion of a customer, with the ids of their leads, before the leads go. Revoke the helpers from `service_role` where its tests pin that.
3. A page with `<Inbox />`, a route with `inboxAction`, `<History />` and the email box on the customer's page, a menu line, guides.
4. Emails that arrive: a route with `takeMail` that stores through `app.inbox_mail_in`, its secret, and the mail worker pointed at it. Run `app.inbound_mail_clean()` each night.
