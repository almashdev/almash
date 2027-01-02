# Kit (next version): letters to the press and to businesses, and a review ask for everybody (REQ-161)

- `outreach` with `sql/outreach.sql.tmpl`: the Growth agent finds papers, blogs and businesses; the site proves the address on their own page, sends one letter and one follow-up, and hands the answer to the right agent. All kinds arrive off, and an Admin reads the sample before one goes on.
- `src/outreach/seeds`: the first letters of the eight brands, each fact with its page.
- `sql/review-asks.sql.tmpl`: one ask and one reminder for every customer, unhappy ones too. Off until an Admin switches it on.
- The sender asks once more for each letter: `app.outreach_claim`, through the new optional `mayLeave` of the outbox runner. Day, hours, numbers and whom we know are checked at that moment.
- An answer from another address counts too, by our subject, by the email it answers, or by the domain of the page. A forgotten contact stays stopped.
- One customer gets one review ask in 90 days, with an unsubscribe link; who was left out is counted with the reason.
- `inbound_mail` gets the column `in_reply_to`, and `inbound_mail_take` keeps it. No other existing table, function or export changed. Nothing sends after the install.

A brand's steps, its hooks and the gaps in its review asks: `src/outreach/README.md`.
