# Kit 0.111.0: code, then the website's AI, then the agents, then a person (REQ-142)

- Chat: `codeThenAi` asks the website's AI only when no rule of the code answers. `siteAnswer` does the same for a chat that waits.
- A request, an email or a message in an account: before an agent starts, the runner asks the site (`site_first`). The site answers with its code or its AI through the agent's own message tool.
- The AI says only what the business's facts say. It quotes them, code finds each quote, number and link back, a second call checks the proof, and the money and promise check of the agents reads the words (`app.site_words_error`).
- A question with "I need" in it ("Do I need a ladder?") gets an answer now and no longer a request for a name.
- A brand takes it with `sql/answer-order.sql.tmpl`, two lines in its chat and one in its agent route: `src/chat/README.md` and `src/agents/README.md`.
- No check is weaker. With no AI key, or when the month's AI limit is used, everything works as before.
