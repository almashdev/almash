# Kit 0.114.0: an email to a desk is answered like a form (REQ-142)

- Before: an email to hello, support, billing or privacy at a brand was only forwarded to a mailbox. Nothing on the site knew that somebody waited.
- Now the site gets every such email, reads what it is in plain code, and turns each one a person wrote into a new request. The order of answers is the same as for a form: code, the website's AI, an agent, a person.
- `mail-in` `sortMail(mail, customer, secret)`: newsletters, automatic answers, bank mail, receipts, sign-in codes and sales pitches to us are set aside. When in doubt it is a person. `newWords(text)`: only what they wrote now, without the quoted history.
- `takeMail` takes `customer` (words only a customer uses) and hands `words` and `why` to the database.
- `sql/mail-answer.sql.tmpl` after `sql/inbound-mail.sql.tmpl`: each email is its own request, so a second one never hides behind an answered first one. An address is no proof of who wrote, and the request says so. A number of somebody else's is kept from the sender. More than 8 emails a day from one address go to a person, from 20 they are set aside. The text of set-aside emails is removed after 30 days, the rest after 180.
- `infra/cloudflare/mail-in`: the worker of Cloudflare Email Routing. It forwards to the mailbox first, as before, then hands the email to the site, signed. Runs through `email-routing.yml` with `answer`: only when the site's door is there. The key is new at each run and never printed.
- The website's AI answers more by itself: 37 of 48 test questions instead of 20, none wrong (`chat/site-ai.ts`).
- `errors-check` says who waits: requests and messages without an answer, 60 days back, counts and ages only.

A brand's steps:

1. Kit 0.114.0. One migration: `inbound-mail`, then `mail-answer` with the name of its lead table, then its own `app._mail_people`, `_mail_items`, `_mail_lead` and `_mail_open`. The pattern is Boook 0250.
2. `app/api/webhooks/mail/route.ts` with `takeMail`, and `MAIL_IN_SECRET` in the server's settings. No secret: every call is refused.
3. After its release: `email-routing.yml` for its domain with `answer`.
