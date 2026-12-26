# Kit 0.98.0: supplier quotes and step reminders (REQ-112)

- `sql/supplier-quotes.sql.tmpl` and `@almash/kit/supplier-quotes` (from the reference platform, REQ-1340): prices of suppliers side by side, for a
  product or for work on one job. A PDF or a pasted email fills in the form; a person confirms the price before it counts. A range, a
  pack price, a total with tax or a number that could be read two ways is left empty. A form opened before somebody else's change is refused. Steps for a
  business: `src/supplier-quotes/README.md`.
- `sql/step-reminders.sql.tmpl` (after `steps.sql.tmpl`, needs patch-fn; also for a database that already has steps, REQ-1374): each step can say
  why it matters, and `app.step_reminders(flow, days)` gives the reminders to send now: on day 2, 5 and 10 of a step by default, each once, one a
  day per person, between 9:00 and 18:00. At the last one the business opens a To do, because then a person should call. In a database that
  has steps already nobody gets an old reminder: only the days still to come count. Run `step_sweep` first in the same tick.
- `steps`: `why` on a stage and `nextCard(track)`: the one thing to do now, why, how long, what to bring, what comes after.
- `steps/StepsCard` with `steps/steps.css`: that card for the supplier's first page, and the same track for staff with what is missing and what to say.
- `sign-docs`: `openPdf` also takes a file the person just chose; an answer nobody reads no longer holds its connection.
- What these functions refuse is written for people and carries the code `P0001`, as in every other part, so each site shows it as written.
- `QuoteStart.work`: a page opens the form for a piece of work.
- Staff read "You can help: ..." beside a step that waits on the supplier, and what is missing without "Your". Work that is compared is "Decided or dropped", not "Bought or dropped".

No change for a business that does not use these parts.
