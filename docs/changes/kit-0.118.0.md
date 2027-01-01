# kit 0.118.0: book or buy by kind (REQ-148)

The customer picks a kind ("T-shirt", "Window cleaning", "1 bedroom") and we pick the exact one. New: `by-category` (`KindTiles`,
`by-category.css`, `kindBlock` for the app) and `sql/by-category.sql.tmpl`.

- The brand answers `app.kinds()` once; the site, the app and staff read the same list.
- The price of the kind shows before anybody commits. Without a price it says that we confirm it first.
- A kind with nothing to sell says so and cannot be pressed. `app.kind_watch()` opens one To do for it and closes it when there is something again.

A brand adds: `app.kinds()`, the template after it, `app.kind_watch()` in its minute job (every 30 minutes), the tiles on its home or
list page, and where it has `app.todo_rule`, a rule for `kind_empty`. Steps: src/by-category/README.md.
