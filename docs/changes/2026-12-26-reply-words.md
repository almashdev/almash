# A To do for a waiting chat says what the person wrote (REQ-141)

`packages/kit/src/sql/reply-words.sql.tmpl`: the To do that the reply watch opens for a chat holds the person's last message (300 characters at most) and the address of that chat. A newer message replaces it within a minute. The hub's list of people who wait reads both, so one person is one row.

Apply it after `reply-watch`, a chat, and To dos with a `url` and a `detail` (`todo-rules`), with `patch-fn` before it. Placeholders: `CHAT_KEY`, `CHAT_WHO`, `CHAT_VISITOR`, `CHAT_URL`.

Test: `packages/kit/src/sql/tests/60_reply_words.sql`.
