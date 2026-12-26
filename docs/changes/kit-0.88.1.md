# Kit 0.88.1: call result in one tap, agent changes in the apps (REQ-112)

- `leads/call` (new): `<CallResult id act />`, five buttons beside the call button of a lead. Each one says what came of the call and
  when the next To do opens. `callTap(fd)` gives the fields of `app.lead_outcome`; `CALL_TAPS` is for an app.
- `leads/app` (new): `createUnsent` and `useUnsentForm`, a form left unfinished in a phone app. One copy for every app.
- `agents`: `changeRows(overview)` gives what every agent changed in words, with `undo` true when an Admin can put it back. The page and
  the apps use the same rows.
- `sql/agent-undo.sql.tmpl`: a reminder, a question or a sent offer says "Already sent". During an undo the setting `app.agent_undo`
  names the record, and `app._agent_undoing(table, id)` says so to a guard that lets a status go only forward. `"sent": true` in a tool's
  `undo` says "Already sent" for a tool whose name does not.

Brands: nothing changes until they use these. A brand on the 0.87.0 template takes the text of this one.
