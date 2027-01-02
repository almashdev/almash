# Kit 0.128.0: five agents in every business (REQ-162, REQ-145, REQ-046, REQ-050)

- **Five agents.** Olivia (customer service), Felix (sales), Gordon (operations), Victoria (finance) and Skye (growth) in each business. A role whose agent goes is a desk of one of them and keeps its account, tools, brief, limits and history. The admin desk completes its plain tasks; approvals, decisions, publishing and money stay a preview. An agent may pass an item to another one, twice at most (`sql/five-agents.sql.tmpl`).
- **What an agent writes.** The exact words of a person go out as given, never "free", no confirmation the record does not show, one agent a person, and a message that was closed without an answer is looked at again. Somebody who wants to work with us is no customer (`agents-words`, `agents-waiting`, `agents-supply`).
- **What our people tell customers is kept** for every agent and the website's AI (`agents-knowledge`, docs/changes/kit-agents-knowledge.md).
- **The steps of a call** go to the business's agent (`agents-calls`, docs/changes/kit-agents-calls.md).
- **A quiz holds nobody up.** A desk that fails its quiz three times is left out of that round, and the next desks go on.
- **A new agent raises no alarm before its first switch-on.** The hourly check names it as not switched on yet. A wrong key from the first day raises none either: look once yourself.
- The limit of $10 a month for all agents, and the checks on money and promises, are as before.
- After a second reading: a passed item stays when the person writes again; an agent passes nothing on after it wrote to that person, nor what a colleague asked (an Admin's request it may); a To do that only an Admin settles is refused to every agent; accept, reject, decline, verify, confirm, settle, release and sending an offer stay a preview; a promise made in a To do that is closed gets a To do of its own.
- Tests: `sql/tests/67_five_agents.sql`, `68_agents_words.sql`, `69_agents_waiting.sql`, `69_agents_knowledge.sql`, `74_agents_calls.sql`, `after/agents-supply.sql`, `agents/sites.test.mjs`, `infra/tests/agents-watch.test.sh`.

What a brand does: one migration, five functions of its own and the agents' briefs, from top to bottom in `packages/kit/src/agents/FIVE.md`. A brand that only takes the new version changes nothing.
