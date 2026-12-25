# Kit 0.74.1: an agent leaves out what it may not say and answers the rest (REQ-050)

- Seen in a live chat: the agent wrote that a request "costs nothing", the check refused it with the words "Hand back", and the visitor got no answer.
- `sql/role-agents.sql.tmpl`: the refusal now says to leave that sentence out and answer the rest. The check is as strict as before.

A business takes it with one patch of `app._agent_figure_error` in its own migration (Boook 0194, CleanGuys 0159). Its brief must not hold the words the check refuses. BuyBack, AdRunners, TokenRocket and PiggyBank take it before their agents are switched on.
