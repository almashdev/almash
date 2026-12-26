# Kit 0.104.4: "a person will reply" is no end of an agent's work (REQ-050)

**Fault.** An agent could tell a customer that a person will reply or check something, and then call its work done. No To do opened, so nobody was told and the customer waited.

**Now** (`sql/agents-always-answer.sql.tmpl`, at its end):
- `app._agent_says_person(text)` knows such a message, and `app._agent_leaves_it(item)` reads the last one the agent sent. A sentence that waits for the customer ("once you send the file, our team will check it") is not meant.
- `app._agent_finished` turns "done" after such a message into a hand-back, with its To do. The message itself still goes out, and no second text follows it.
- `app._agent_handbacks_tick` keeps that To do open when the customer only says thank you.
- `app._agent_gives` also refuses extra time in other words: "we are offering you two free days", "we gave you a free month".

A business that has 0.104.0 already takes the block that starts at `"A person will reply" is no end of the work` as its next migration. Test: `src/sql/tests/58_agents_always_answer.sql`.
