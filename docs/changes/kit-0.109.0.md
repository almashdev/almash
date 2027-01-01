# Kit 0.109.0: a live chat for customers in any phone app (REQ-136)

One part for the whole visitor side of the live chat, so a brand's app adds it with a page of ten lines instead of its own copy.

- `chat/use-visitor-chat`: `useVisitorChat({ post, keep, vid, page, item, open, active, emailOnly })` holds the conversation: opening it, reading new messages, sending, asking for a person, leaving a way to answer, cards and likes. The website's widget uses the same one now.
- `chat/visitor-state`: the same as plain values, for tests and for an app with its own look (`mergeChat`, `askContact`, `CHAT_WORDS` and the rest).
- `native-app/ChatTalk`: the talk and the box to write in, always above the keyboard, on a phone, an iPad and a folding phone. The app gives it a page or a sheet.
- Also fixed on the website: words that did not go out left a copy in the list and stood in the box as well. They now stand in the box only.
- A way to answer that is neither an email nor a phone number ("call me") was taken as saved, and nothing was kept: the visitor waited for an answer that could not come. It is refused now, in words.
- A visitor who already left an email or a phone is no longer asked for it again when a person is called in.
- `native-app/ChatCards` is drawn in the brand's typeface.

For a brand: nothing to do for the website. An app whose chat is its own code can drop it for `ChatTalk`. An app with no chat adds a page: Zillions `apps/zillions-native/src/screens/Chat.tsx` is the example. No migration.

Tests: `src/chat/visitor-state.test.ts`; Zillions `tests/e2e/public.spec.ts`, "live chat".
