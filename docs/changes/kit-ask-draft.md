# Kit: an agent asks the right person (REQ-161, draft)

- New `sql/ask.sql.tmpl`: questions with who, what happened, advice and two or three answers; audiences, put off, answers by number, the count of a day. It changes `app._agent_finished`, `app.agent_op` (`finish` takes `ask`, new step `ask_check`, `next` carries earlier decisions) and `app.reply_watch`.
- One of the two for each matter: a question, or the To do "needs a person" as before. Safety and money out stay a To do; the question only opens it.
- New `src/ask`: the full-screen page, the page an alert opens, the server side. New `native-app/AskScreen` for the phone app, on the same model.
- `agents/route.ts` lets the step `ask_check` through.
- Starts off. A business fills its audiences and hooks, and switches it on once the runner sends `ask`. Wiring: `packages/kit/src/ask/README.md`.
- Tests: `sql/tests/67_ask.sql`, `src/ask/ask.test.ts`.
