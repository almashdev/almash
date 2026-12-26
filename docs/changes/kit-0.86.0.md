# Kit 0.86.0: what the agents changed, with undo (REQ-112)

From CarmaCars 7560. An Admin could see that an agent did something, not what a record said before, and had to put it back by hand.

- `sql/agent-undo.sql.tmpl` (new): a confirmed change by an agent keeps the record's columns before and after. The Agents page lists
  the newest 60 changes with what changed, a link to the record and Undo. An undo works once, for an Admin only, and is refused when the
  record changed since, when the business's rules set something else, when the old values no longer fit, or when it would write to a customer. A change with no undo says
  why: already sent, a person decides it, a note stays.
- `agents`: `AgentsPanel` shows the list when `agent_overview` gives it; `changeLines` and `toolWords` say a change in words, for an app.
- `sql/checks/role-agents.sql`: every undo names a table, columns and a field that exist.

Limits: what a tool did to other records (a To do it closed) stays as it is. Changes made before this version have no old values.

Brands: a migration with the template (patch-fn on top), `undo` on the tools that change one record in docs/agents/agents.json, and the
seed again. A brand that only takes the tag sees no difference.
