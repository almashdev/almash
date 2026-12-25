# Kit 0.62.0: unfinished forms and the photo phone box become leads (REQ-123)

- `@almash/kit/leads`: a contact typed in a form and not sent becomes a lead after 10 minutes. No account and no marketing consent is made from it, and nothing is kept after a visitor chose only what is needed or sends Global Privacy Control.
- The phone box asks for a number after the free photos, with a skip and a sign-in. The photos stay in the page.
- Follow-up: a claim that ends when nobody makes contact, outcomes, a reminder To do and one "finish your request" email.
- Database part: `sql/leads.sql.tmpl`, after the lead dashboard. Wiring: `packages/kit/src/leads/README.md`.
