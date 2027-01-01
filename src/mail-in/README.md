# mail-in: emails that arrive (REQ-112)

One Google mailbox may serve several businesses. `assets/mail-in/mail-in.gs` runs in that mailbox every 5 minutes and hands each
new email to the site of the business it was sent to, signed with that business's own secret.

- `takeMail(req, options)`: the door, for `app/api/inbound/mail/route.ts`. No secret set: every call is refused.
- An Interac notice goes to `app.bank_receipt_take` (sql/bank-receipts.sql.tmpl), with the answer of `payments/interac-dkim`:
  only an email with Interac's own signature, sent to the address in `payTo`, can be recorded by itself. The email is not kept.
- Every other email goes to `app.inbound_mail_take` (sql/inbound-mail.sql.tmpl), without card and insurance numbers and codes.
- Emails to a desk are answered (REQ-142): `sortMail` says what each email is, `sql/mail-answer.sql.tmpl` makes a request of what a person wrote, and
  the worker in infra/cloudflare/mail-in hands them over: docs/changes/kit-0.114.0.md.
- A business with one inbox (`inbox`) stores them through `app.inbox_mail_in` instead: it ties an answer to the email it answers by `in_reply_to`.
- Screens: `payments/BankReceipts`, `mail-in/MailList`.

How a brand adds it: docs/changes/kit-0.93.2.md in the almash repository.
