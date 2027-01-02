# What our people tell customers is kept, for the agents and the website (REQ-145, REQ-046, REQ-162)

- `sql/agents-knowledge.sql.tmpl`: one list of questions and answers for every agent of a business and its website's AI. Once a day one model run reads the conversations of the day before. The database keeps what a person of the team told a customer, in that person's own words (two of three words of the answer, and every number, place and day; what only the customer wrote never counts), and refuses a price, a favour to one person, a promise, a code or a name. Nothing leaves the list by itself. What an Admin takes away stays away.
- The agents use such a line at once. The website says it only after an Admin pressed Yes on the Agents page; one To do a week at most asks for all new lines together.
- A day counts as read only when it was read. A day the runner missed is read later, at most three days back, within the same limit.
- Two answers that differ: one To do for an Admin, once. The Agents page shows both, and the old one stays until somebody picks.
- A price stands only as a setting, `{deposit}`, also for an Admin, so a changed setting changes the answer.
- What a customer still waits for since yesterday goes to an agent once, by day, at most five a day.
- On weekdays one business takes a test of ten questions. A wrong answer shows on the Agents page and is asked again.
- A figure of the list counts as ours in a message only when an Admin wrote the line or it comes from a setting. The money and promise checks are as before.
- The runner (`agents/`): one reading for each business in place of one for each agent, after 8:00 in place of 6:00, inside the business's share of the day and never from the part kept for people who wait.
- `agents-learn.sql.tmpl`: grants and index as the kit's security test asks. It had no kit test: it is tested with the list now. A brand that applied it needs nothing.
- Tests: `sql/tests/69_agents_knowledge.sql`, `agents/agents.test.ts`, `chat/site-ai.test.ts`, `agents/sites.test.mjs`.
- A brand's steps: `packages/kit/src/agents/KNOWLEDGE.md`.
