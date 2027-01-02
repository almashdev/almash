# Kit 0.129.0, the part of REQ-150: no answer twice, short texts, late follow-ups counted without the agents (REQ-150)

1. **The chat never gives the same answer twice in a row** (`chat/same.ts`). A visitor who asks again did not get what they needed: a common question, a list of items, the planner's question for a name, an answer of the website's AI. The next step answers instead: the website's AI, an agent, a person. Opening words ("Good question.", "Sure,") and the line that asks for a phone number do not make an answer new. A second hello gets another line. A site on `runAgent`, `rulesAgent`, `codeThenAi`, `knownAnswer` or `siteAnswer` gets it with this tag. A site with its own answers asks `saidAlready(history, reply)` before it sends one.
2. **A text nobody typed has at most 300 letters, in whole sentences**: `fitText` in `comms`, and `app.text_fit` (`sql/text-fit.sql.tmpl`) for a business that stores its texts in SQL, in place of `left(text, n)`.
3. **Late follow-ups are counted by the site's minute tick too** (`sql/follow-watch-tick.sql.tmpl`). Only the round of the agents counted them, so with the agents' server down nobody heard that leads wait.

A brand's steps (docs/changes/kit-0.129.0.md has them in order with the rest): install the tag; one migration with `text-fit` (when it stores automatic texts) and `follow-watch-tick` (every business with `follow-ups`).

Tests: `packages/kit/src/chat/chat.test.ts`, `site-ai.test.ts`, `comms/comms.test.ts`, `sql/tests/78_text_fit.sql`, `77_follow_watch_tick.sql`.

Agent instructions: none
What's new: none here, each brand writes its own line
