# Kit (next version): letters to the press and to businesses, and a review ask for everybody (REQ-161)

- `outreach` with `sql/outreach.sql.tmpl`: the Growth agent finds papers, blogs and businesses; the site proves the address on their own page, sends one letter and one follow-up, and hands the answer to the right agent. All kinds arrive off, and an Admin reads the sample before one goes on.
- `src/outreach/seeds`: the first letters of the eight brands, each fact with its page.
- `sql/review-asks.sql.tmpl`: one ask and one reminder for every customer, unhappy ones too. Off until an Admin switches it on.
- No existing table, function or export changed. Nothing sends after the install.

A brand's steps, its hooks and the gaps in its review asks: `src/outreach/README.md`.
