# Kit 0.109.5: more promises in other words are refused (REQ-050)

- `sql/agents-always-answer`: an agent never writes that there is a bonus, a topped up or matched price, more days on an offer, or money by a named day.
- The agent rewrites the sentence, so the customer still gets an answer. No check is weaker.
- 33 sentences that must be refused and 22 ordinary ones that must go out are in the test.
