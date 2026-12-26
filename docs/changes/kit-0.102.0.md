# Kit 0.102.0: an agent always answers (REQ-050)

**Faults.**
- An agent could close a conversation as done with no answer sent. Nobody then looked at it for 12 hours.
- When an agent gave a conversation to a person, or stopped, or the agents were paused by the budget, the customer heard nothing.
- A refund, a credit or free days were refused only with an amount or the word "free". Worded promises went through, and so did "nobody is here" and "wait with paying".
- A person who decided something had to write to the customer; the agent never took it further.

**New: `sql/agents-always-answer.sql.tmpl`**, after `role-agents`, `agent-undo` and `todo-rules`, with `patch-fn` on top.
- "Done" while the customer waits becomes a hand-back. Only an answer that went out, or the word that none is needed, ends it.
- At a hand-back, a stop or a pause, code sends one fixed text: we have your message and a person replies. Once in 12 hours. A person gets one To do, told again after 4 hours, by day, three times at most.
- Somebody who writes again is answered at once, at most 8 runs a day for a conversation.
- Agents page, on a conversation: "Decide, and let the agent answer", and "Only a person writes to them".
- Every message is read sentence by sentence. Money, days or a credit in any words, "nobody is here" and "wait with signing, paying or booking" are refused with the reason, and the agent writes it again. Our own published rules, with their condition, may be said. The checks on amounts stay as they were.

- A limit of the day, or a run cut off by the budget, gives the conversation to a person at once.

**Placeholders:** `{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}`, `{{TODO_PERSON}}`, `{{TIMEZONE}}`. **Hook:** `app._agent_hold_call(item)` for a message tool that asks for more than its target and its body. `app._agent_person_wrote(conv, since)`: whether a person of the team wrote there; without it a person closes the To do of a conversation that got the fixed text. `app._agent_hold_mail(answer)`: a site whose own code sends the email of a reply says yes when the answer names one, and passes `held` to `agentRoute`: it sends the email of the fixed text too. `app._agent_settle(interval)`: the settle time of a list of waits other than live chat, so a message that came in while the agent worked still counts at its end. A business that limits how often it writes to one person leaves the fixed text out of that count.

**Runner (`agents/`).** Says whether the customer got an answer, hands waiting conversations over while the agents are paused, and writes a heartbeat that the server health check reads. The limit of the month is as before. It works with a site that has not taken the migration yet.

Tests: `src/sql/tests/58_agents_always_answer.sql`, `src/agents/agents.test.ts`, `agents/sites.test.mjs`, `infra/tests/agents-watch.test.sh`.
