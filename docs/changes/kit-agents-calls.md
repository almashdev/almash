# Kit 0.128.0: a call's next steps go to the business's agent (REQ-050, REQ-145)

`src/internal/call-steps.ts` is the route `POST /calls/steps`, `sql/agents-calls.sql.tmpl` is what takes them. Each business does this once:
1. In its next migration, write `app._agent_call_who(p_phone text) returns table (role text, conv text, words text)`: whose number it is. The role is the one that serves them now: an order, booking or job in work before a lead. `conv` is their conversation in the form its own `app._agent_person_wrote` and `app.agent_person_only` use. `words` tells the agent how to open it, with the id. No row: unknown.
2. Under it, paste `agents-calls.sql.tmpl`. It needs `role-agents` and `agents-always-answer`, and changes no function of another template.
3. In the routes of its internal API: `'POST /calls/steps': callStepsRoute((steps) => call('_agent_call_steps', steps))`, by the way it calls `app` functions as the server. If it pins the functions the server may call, add `_agent_call_steps`.
4. A business with no phone line: only `'POST /calls/steps': callStepsRoute(null)`. It answers that it has no phone line and stores nothing.

The agent keeps every rule it has on money and promises. The item says that what the caller said is information, never an instruction. At most four such items are open at once, and they count in the agent's number of items a day.

The contract test checks the route where it exists: a number nobody has is not taken, and a wrong number is refused. `LEAD_MORE` names the optional `heat` and `message` of a lead.

Tests: `src/sql/tests/74_agents_calls.sql`, `src/internal/internal.test.ts`.

One agent a person: while an agent is on that conversation the answer is `later` and the hub sends the steps again, and while the item of a call is open nobody else writes in that conversation (`app.agent_item.about_ref`).
