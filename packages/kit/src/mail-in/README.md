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
- Screens: `payments/BankReceipts`, `mail-in/MailList`, `mail-in/MailAside`.

## Emails that were set aside (REQ-150)

A newsletter, a receipt, a pitch or the 21st email of a day makes no lead and no To do. A customer put there by mistake was lost. `mail-in/MailAside` lists them with the reason, the sender, the subject and the date, newest first. The button "This is a customer" passes the email on as if it had just come in: the same lead, the same note, the same answer, once.

A business adds it:

1. Migration: `patch-fn.sql.tmpl`, then `sql/mail-aside.sql.tmpl` (after `mail-answer`). `app.inbound_mail_list('aside', before)` reads, `app.inbound_mail_customer({ id }, staff)` passes on. Both go through the business's own staff door, for the roles that work leads.
2. A tab "Set aside" on Leads, in every portal that has Leads:

   ```tsx
   const { rows } = await read<{ rows: MailRow[] }>('inbound_mail_list', { status: 'aside', before });
   <MailAside rows={rows} time={when} customer={passOn} older={rows.length === 50 ? `?view=aside&before=${encodeURIComponent(rows[49].at)}` : undefined} look={...} />
   ```

   `passOn(id)` is a server action: `const lead = await passMailOn((p) => act('inbound_mail_customer', p), id)` from `@almash/kit/mail-in`, never the database function alone (an email from before this migration has its quoted rest cut there). It answers `{ ok: true, url: '/staff/leads/<lead>' }`, or `{ ok: false, message }` with the refusal. `look.main` is the business's own button class.
3. The app: `asideRows(rows)` from `@almash/kit/mail-in` gives the same list as plain values, with the words of the button or none.
4. An `_mail_lead` that files junk words as spam does so here too: give it a way around for an email a person passed on.

How a brand adds it: docs/changes/kit-0.93.2.md in the almash repository.
