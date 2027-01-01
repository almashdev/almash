# Kit 0.121.24: words no person would write are put right, and fail the checks (REQ-156)

- `email` `tidyEmail`, `sayOne`: on the way out (`joinDue`, so `runOutbox` and every business that joins its own mail) an email says "1 day" for "1 days", "2 weeks" for "2 week(s)", "$2,000.00" for "$2000.00", "1,480 points" for "1480 points", and has one full stop where a reason brought its own. Amounts of a coin stay as they are: people copy them. Nothing to wire.
- `sql/plain-words.sql`: run after the last database test. It reads every alert, To do and notice the tests made and fails on "1 days", "stay(s)", "A extra", "$2000.00", "2027-01-11", two spaces and the like. A business runs it with a last file in `db/tests`: `\ir ../../node_modules/@almash/kit/src/sql/plain-words.sql`.
- The templates `role-agents`, `mail-holder`, `follow-ups`, `crawl-watch` and `todo-rules` write such texts right from the start. A business that has them already takes `NNNN_alert_words.sql`.
- Not covered: texts that no test makes.
