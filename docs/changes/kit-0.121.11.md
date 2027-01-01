# Kit 0.121.11: a message with two questions gets two answers (REQ-142, REQ-145)

Live tries of Jan 1 2027 on three sites: "can I rent a tent next weekend, and what happens if it rains?" showed four tents and nothing more. A request with a question beside it was only asked for a name. One of two questions was answered, and the chat counted as answered, so the website's AI, the agents and the team never saw the other one.

- `src/chat/parts.ts`: `questionsIn(text)` finds each question of a message, in the visitor's own words.
- `codeThenAi` answers each question: code first, then the website's AI with the whole message as context. What is still open goes on to an agent, and the chat's reason names it. The visitor reads the answer we have at once, then that the rest comes here.
- Our question for a name and an email stands under the answers, never in place of them.
- `siteAnswer`: code answers a form or an email only when it can answer every question of it. Before, one matching question ended it.
- `answerEach(text, one)`: the same for a site with its own chat code.
- While a chat waits, an email address or a phone number typed as a message is kept as the place the answer goes to, like one typed in the box.
- "What happens if", "what if" and "what about" are no search for an item.

A brand's steps: take the tag. Nothing in the database changes. A site with its own chat code (not `codeThenAi`) calls `answerEach` and hands the chat on when `open` is not empty.
