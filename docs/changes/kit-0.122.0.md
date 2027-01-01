# Kit 0.122.0: the inbox where emails also become leads (REQ-150)

Found in a business that has both `inbox` and `mail-answer` (every email becomes a lead of its own). `sql/inbox.sql.tmpl`:

- An email that answers one of ours, from the address we wrote to, is in the conversation we wrote in. The lead it became comes along, however often they write back.
- That lead is seen by those who may see the older lead it belongs to, no longer by every seller. An answer from another address stays apart, is suggested, and only those who may see the lead we wrote to read it.
- The seller who answers reaches every lead of the conversation, also one that went to a colleague or to nobody. Before, it stayed new and somebody could answer it a second time.
- `app.inbox_forget` also empties the name, email, phone and message of the leads that the deleted emails became. Their rows stay.
- `_inbox_lead_answered` (a hook of the brand): change the lead only. Where a trigger on the lead closes its To do, a second update of `app.todo` in the same statement fails with "tuple to be updated was already modified", and the answer did not go out.

Test: `src/sql/tests/after/inbox-leads.sql`.

A brand's steps: a brand without the inbox takes it from this tag. One that has it from 0.121.0 writes `_inbox_mails`, `_inbox_all`, `_inbox_near`, `_inbox_after` and `inbox_forget` again from this template in its next migration, and looks at its own `_inbox_lead_answered`.
