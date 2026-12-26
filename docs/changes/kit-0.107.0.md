# Kit 0.107.0: the live chat's cards in the phone apps (REQ-136)

The cards and buttons of the live chat (kit 0.105.0) in the phone app: View opens the item in the app, Ask about this, I like it and Not for me work as on the website.

- `native-app/ChatCards`: `ChatCards` under an answer that has cards, `ChatChoices` for the buttons.
- `chat/use-chat-ui`: `useChatUi` holds what was liked and turned down, the buttons to show now and the greeting of an empty chat. The website's widget uses the same one.
- An app keeps `ui` of each message it reads from `/api/chat` and passes the website's address for the pictures.

Test: `src/chat/chat.test.ts`.
