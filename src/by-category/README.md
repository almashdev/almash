# by-category: book or buy by kind (REQ-148)

The customer picks a kind ("T-shirt", "Window cleaning", "1 bedroom"), we pick the exact one: the cheapest that fits. The price shows before they commit.

1. **Database.** `sql/by-category.sql.tmpl`, after the alerts part. The brand writes `app.kinds()`: a jsonb array in the shape of `Kind` (model.ts). `open` is false when nothing of the kind can be sold.
2. **Site.** `KindTiles` with `by-category.css` on the home and the list page; set `--knd-*`. In the app: `kindBlock`.
3. **The pick.** One function in the brand's database answers what we pick; site, app and staff all ask it. If what was picked is gone later, the replacement is of the same kind at the same price.
4. **Never empty without a word.** `app.kind_watch()` in the minute job (every 30 minutes is enough) opens one To do for each kind with nothing to sell and closes it when there is something again.
