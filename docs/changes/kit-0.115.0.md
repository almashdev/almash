# Kit 0.115.0: staff add the email address of a lead who left none (REQ-136)

- Found by pressing every staff button in one business: a person who called left a phone number only. A quote goes by email, and the lead page said "Ask for their email address first" with no place to type it. Five businesses had the same dead end.
- `sql/lead-email-add.sql.tmpl`: `app.lead_email_add(staff, p)` saves a missing address. It checks the address, refuses one that bounced, and never changes an address that is there. The people who may write to the lead may add it.
- `LeadEmailBox` takes `add` and an empty `to`: it shows the address field, then turns into the email box. `addLeadEmail` is the server action's part.
- A brand's steps: write `app.lead_email_added` over its own tables (the address on the lead, a note with who added it, and an open request made from this lead), apply the template, add `lead_email_add` to its door for the roles of `lead_email`, pass `add` on the lead page and drop the `l.email &&` around the box, add the same form to the lead page of the phone app, and one line in the Sales guide.
