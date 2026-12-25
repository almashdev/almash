# Kit 0.73.6: agents answer a live chat after about 2 minutes (REQ-050)

A visitor in a live chat waited 11 to 16 minutes for an agent: 10 minutes for a person, then up to 5 for the next list and the answer itself.

- `sql/role-agents.sql.tmpl`: two settings in `app.agent_setting`: `chat_wait_minutes` (2, a chat nobody has) and `taken_chat_wait_minutes` (10, a chat a person has). `app._agent_chat_wait(taken)` gives the wait. The list of work is made once a minute, not once in 5.
- `agents/agent.mjs`: asks each site once a minute.
- Unchanged: the To do of the reply watch (its own window), and every other kind of work (10 minutes or more).

What a business does in its own migration (Ajar 0191, Zillions 0142, CleanGuys 0156, Boook 0190):
1. Add the two columns and `app._agent_chat_wait`, and patch the gate of `app._agent_sweep` to 50 seconds.
2. In its list of waiting chats, use `app._agent_chat_wait(<a person has the chat>)`, and leave out a chat where a person typed in the last 2 minutes.
3. In `chat_reply`, refuse when a person is typing, answered since the visitor last asked, or has the chat and still has time. So staff take a chat over at any time. Boook has no typing sign: there a person who opened the chat has it.

BuyBack, AdRunners, TokenRocket and PiggyBank take the same before their agents are switched on.
