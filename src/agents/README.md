# @almash/kit/agents

One agent for every staff role of a business (REQ-050), with the guardrails in the database. An agent is a staff account of its role: it
works through the business's own door, sees what that role sees, and has only the tools listed for it. Every agent starts off.

1. `docs/agents/` in the brand repo: `agents.json` (the roles and their tools), `rules.md` (the business's facts and limits, every agent
   gets them) and `<role>.md` (one brief per role: what to look for, what to do, when to hand back).
2. A migration: `sql/role-agents.sql.tmpl` filled; the hook `app._agent_work(role)` (what waits for a role now, a routine only when there is
   something to check); `app._agent_own` when the door has no fitting call; then the output of `bin/agents-sql.mjs`.
3. `POST /api/agent`: `export const POST = agentRoute((hash, op, args) => ...)` calling `app.agent_op(hash, op, args)` as the server role.
   When the site's own code sends the email of a reply (and not the database), pass the third argument `held(mail)`, which sends it the same way for a
   fixed text, and replace the hook `app._agent_hold_mail(answer)` so that it says yes when the answer names an email.
4. The Agents page for Admin and staff: `<AgentsPanel d act notice />` from `@almash/kit/agents/view` with `agents/agents.css`; `d` is
   `app.agent_overview(staff)`, `act` passes `deskAction(fd)` to `app.agent_desk_do(staff, action, p)`.
5. `db/tests`: `\ir` `sql/checks/role-agents.sql` (every role has an agent, every tool works in its role), and `bin/agents-sql.mjs --check`.

A tool: `{tool, call, name, about, params, required, fixed, tag, needs, body_key, target_key, prepares, preview, sample}`. `call` and `name` are the
door call. `fixed` adds values the agent cannot change. `tag` on a read names the record it shows; `needs` on a write lists the tags to read
first. A message to a person has `body_key` and `target_key`. `prepares` marks a write that only asks a person to move money. `sample` is
for the check.

What the agents changed, with undo (REQ-112): apply `sql/agent-undo.sql.tmpl` after role-agents with `patch-fn.sql.tmpl` on top, then seed
again. The page needs no change. A write that changes one record gets `undo` in agents.json: `{table, key, by, cols, label, path}` (`key`
the field of the call, `by` the column it is found by, both `id` by default; `cols` every column the tool changes). A confirmed call keeps
those columns before and after, and an Admin puts them back once. It is refused when the record changed since, when the business's rules
set something else, and when it would write to anybody outside the staff. Messages, money and notes have no undo, and what a tool does to
other records (a To do it closed) stays as it is. Hooks: `app._agent_outbound()` for a business with another outbox and
`app._agent_undone(staff, table, id, text)` for a line on the record's own history. A guard that lets a status go only forward asks
`app._agent_undoing(table, id)`, so an undo passes it. `"sent": true` in `undo` says "Already sent" for a tool whose name does not.

Always an answer (kit 0.104.0): apply `sql/agents-always-answer.sql.tmpl` after agent-undo and todo-rules, with `patch-fn.sql.tmpl` on top. A
person who wrote is never left without a word: when an agent hands back, fails, says "done" without an answer, or is paused, code sends one
fixed text and a person gets one To do, told again after 4 hours. On the Agents page a person writes what they decided and the agent tells
the customer, or keeps the agents out ("Only a person writes to them"). No message gives money or time away in any words, says that nobody is
here, or tells anybody to wait with paying, booking or signing. Hook: `app._agent_hold_call(item)` for a business whose message tool asks for
more than its target and its body, and `app._agent_person_wrote(conv, since)`: a person answered, so the To do closes.

Nobody missed (kit 0.112.0, REQ-143): apply `sql/six-misses.sql.tmpl` after answer-order, `patch-fn.sql.tmpl` in front, and `sql/refund-once.sql.tmpl` where the site has `app.refund_ask`. It reads a conversation as lists of `{sender | from | direction | who, body | message | text}`, and an order by its `paid`, `balance`, `owed`, `due` fields: a read that shows neither gets no check.

Exact words, one agent a person and the supply side (REQ-145): apply `sql/agents-words.sql.tmpl`, `sql/agents-waiting.sql.tmpl` and `sql/agents-supply.sql.tmpl`, in that order. [WORDS.md](WORDS.md) lists the placeholders and what each brand writes first.

The website first (kit 0.111.0, REQ-142): apply `sql/answer-order.sql.tmpl` and pass a fourth argument to `agentRoute`:
`async ({ record }) => { const text = askedIn(record); return text ? siteAnswer(brand, siteAi, { text }) : null; }` (`@almash/kit/chat`). Before an
agent starts on a request, an email or a message, the runner asks the site. The site opens the same records as the agent, answers with its
code or its AI when the facts answer it, and sends that through the agent's own message tool, so every check holds. Otherwise the agent runs.

Five agents (REQ-162): `sql/five-agents.sql.tmpl` after `agents-learn` and follow-ups and before `agents-words`, `patch-fn.sql.tmpl` in front, then `app._agent_five({...})`. Each agent has one key, one
switch and a name for the staff; a role whose agent went is a desk of it, with its own account, tools and limits. Agents pass work to each other
with `pass_to`, twice at most. A tool of a preview-only desk may carry `"preview": false`, never one that decides, publishes or prepares money.
`FIVE.md` takes a brand through all of it, from the first template to the switch on the server.

What an agent does with the parts ask, outreach, collect and reach: `PARTS.md` here, one table of calls (`sql/agent-calls.sql.tmpl`, kit 0.131.0).

The runner is `agents/` in this repository; it runs on the server, never in a brand's site.

What our people tell customers, kept for the agents and the website: `KNOWLEDGE.md`.
