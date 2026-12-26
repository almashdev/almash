# Kit 0.105.0: items as cards in the live chat (REQ-136)

The assistant answers "what do you have?" with cards the visitor can use, not only words. Each card has a picture, the price, "View", "Ask about this", "I like it" and "Not for me". What was turned down stays out of the next answers, what was liked comes first, and staff see both above the thread. Buttons under the greeting start the chat with a tap.

- `chat/cards.ts`, `BrandChat.items`, `VisitorDeps.choices`, `ChatDb.taste`, all optional: a business that adds none of them sees no change.
- `sql/chat-cards.sql.tmpl` after chat and chat-waiting, one migration. Only an item this chat was shown can be liked, and the name staff read is the one that was shown.
- How to add it: `packages/kit/src/chat/README.md`, "Cards and buttons in the chat".

Also fixed: "I am interested in ..." or "I'm looking for ..." was read as the visitor's name, so a lead could be called "Looking For". Every business gets this with the version.

Checked: unit tests in `src/chat`, database test `40_chat_cards.sql`, and the widget used in a browser at 1100 and 375 px against a real database, with an accessibility check.
