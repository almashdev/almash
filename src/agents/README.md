# @almash/kit/agents

One agent for every staff role of a business (REQ-050), with the guardrails in the database. An agent is a staff account of its role: it
works through the business's own door, sees what that role sees, and has only the tools listed for it. Every agent starts off.

1. `docs/agents/` in the brand repo: `agents.json` (the roles and their tools), `rules.md` (the business's facts and limits, every agent
   gets them) and `<role>.md` (one brief per role: what to look for, what to do, when to hand back).
2. A migration: `sql/role-agents.sql.tmpl` filled; the hook `app._agent_work(role)` (what waits for a role now, a routine only when there is
   something to check); `app._agent_own` when the door has no fitting call; then the output of `bin/agents-sql.mjs`.
3. `POST /api/agent`: `export const POST = agentRoute((hash, op, args) => ...)` calling `app.agent_op(hash, op, args)` as the server role.
4. The Agents page for Admin and staff: `<AgentsPanel d act notice />` from `@almash/kit/agents/view` with `agents/agents.css`; `d` is
   `app.agent_overview(staff)`, `act` passes `deskAction(fd)` to `app.agent_desk_do(staff, action, p)`.
5. `db/tests`: `\ir` `sql/checks/role-agents.sql` (every role has an agent, every tool works in its role), and `bin/agents-sql.mjs --check`.

A tool: `{tool, call, name, about, params, required, fixed, tag, needs, body_key, target_key, prepares, sample}`. `call` and `name` are the
door call. `fixed` adds values the agent cannot change. `tag` on a read names the record it shows; `needs` on a write lists the tags to read
first. A message to a person has `body_key` and `target_key`. `prepares` marks a write that only asks a person to move money. `sample` is
for the check.

The runner is `agents/` in this repository; it runs on the server, never in a brand's site.
