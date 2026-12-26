# Kit 0.91.3: call result in one tap, agent changes in the apps (REQ-112)

- `leads/call` (new): `<CallResult id act />`, five buttons beside the call button of a lead. Each one says what came of the call and
  when the next To do opens. `callTap(fd)` gives the fields of `app.lead_outcome`; `CALL_TAPS` is for an app.
- `leads/app` (new): `createUnsent` and `useUnsentForm`, a form left unfinished in a phone app. One copy for every app.
- `agents`: `changeRows(overview)` gives what every agent changed in words, with `undo` true when an Admin can put it back. The page and
  the apps use the same rows.
- `sql/agent-undo.sql.tmpl`: a reminder, a question or a sent offer says "Already sent". During an undo the setting `app.agent_undo`
  names the record, and `app._agent_undoing(table, id)` says so to a guard that lets a status go only forward. `"sent": true` in a tool's
  `undo` says "Already sent" for a tool whose name does not.
- Undo, after review: the To dos that the same call closed open again with it. A call that wrote to somebody outside the staff is marked
  in `agent_call.sent` and has no undo.
- `sql/leads.sql.tmpl`, after review: a row says if it `made` its lead. Only that browser changes, closes or deletes the lead: a stranger
  who types the address of somebody else leaves a note and no more. When the person at a browser changes, the first row stays with its lead.
  "Only what is needed" deletes what was typed and not sent; a form that was sent stays. A row closed for another person is `retired`.
  At most ten new rows a day from one address and 300 a day in all. `app.lead_erase(email, phone)` deletes what an erased person typed: the
  brand's own erasure calls it. The limit on `lead-typed` is 30 an hour.

Brands: nothing changes until they use these. A brand on the 0.87.0 template takes the text of this one.
