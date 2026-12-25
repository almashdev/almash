# Kit 0.65.2: leads, faults found in review (REQ-123)

- `leads/capture`: a form that was sent is not saved again when its field loses the focus as the form goes away. Typing again starts a new one.
- `sql/leads.sql.tmpl`: `lead_typed`, `lead_form_done`, `lead_forget`, `lead_give_back` and `lead_follow` changed. The database looks back ten minutes for the sent form.
- A lead that two devices share is never changed by what one of them types: it becomes a note on the lead.
- "Needed only" also deletes the lead made of what this browser typed, when nobody contacted it.
- One row a brand's own rule refuses is left out. The others go on.
- A lead that is given back, or whose claim ends, asks the team again at once.
- A number left in the phone box folds into the form the same browser sends, when `lead_form_sent` finds that form.

**A brand that already runs 0.63.0:** a new migration with these five functions as `create or replace`, from this template. In `lead_form_sent`, return before closing when the lead is a `phone_box` lead and no form was found by its contact.

Test: `packages/kit/src/sql/tests/46_leads.sql`.
