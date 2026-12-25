# Kit 0.56.0: one agent for every staff role of a business (REQ-050)

- `sql/role-agents.sql.tmpl`: an agent is a staff account of its role that works through the business's own door, with only the tools listed for it. A write is previewed (run, then rolled back) before it is confirmed; money, access and settings cannot be listed; a message needs our records first, goes only to somebody the item or a read names, and carries no email address, phone number or banned word; administrators' agents only preview. Every agent starts off and gets work only after it passed its academy.
- `@almash/kit/agents`: the runner's address (`agentRoute`) and the form of the Agents page; `@almash/kit/agents/model` without the server parts; `@almash/kit/agents/view` the page; `agents/agents.css`.
- `bin/agents-sql.mjs`: the seed of a business's agents from `docs/agents/`, and `--check`.
- `sql/checks/role-agents.sql`: the check every business runs: every staff role has an agent and every tool works in its role.
- The refused-card alert and email skip agent accounts. The bug report button's icon keeps its size when a brand gives the button its own class.
- A brand needs a migration only when it adds its agents.

Test: src/sql/tests/45_role_agents.sql, src/agents/agents.test.ts
