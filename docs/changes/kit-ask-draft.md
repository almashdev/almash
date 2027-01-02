# Kit: an agent asks the right person (REQ-161, draft)

- New `sql/ask.sql.tmpl`: questions with who, what happened, advice and two or three answers; audiences, put off, answers by number, the count of a day. It changes `app._agent_finished`, `app.agent_op` (`finish` takes `ask`, new step `ask_check`, `next` carries earlier decisions) and `app.reply_watch`.
- One of the two for each matter: a question, or the To do "needs a person" as before. Safety and money out stay a To do; the question only opens it.
- New `src/ask`: the full-screen page, the page an alert opens, the server side. New `native-app/AskScreen` for the phone app, on the same model.
- `agents/route.ts` lets the step `ask_check` through.
- Staff without `sees_money` or `sees_contact` read no such words in an Admin's answer either, only who answered. Each part of a last name and foreign phone numbers are removed; with no known name the question is for the Admins.
- A question ends with the To do or the person that took its matter. `app.ask_forget` removes a person's words.
- The page waits for a payment, a frame in use, an error line and a running save, and goes on after the person signed in again.
- `native-app/rn/ui` tells it about a busy Button and a bad Note; their look is the same.
- Starts off. A business fills its audiences and hooks, and switches it on once the runner sends `ask`. Wiring: `packages/kit/src/ask/README.md`.
- Tests: `sql/tests/67_ask.sql`, `src/ask/ask.test.ts`.
