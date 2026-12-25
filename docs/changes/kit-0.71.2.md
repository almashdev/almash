# Kit 0.71.2: staff tables as blocks on a phone (REQ-113)

- `lead-dashboard`: under 768 px each source, game and prize is a block with its figures under each other.
- `reply-watch`: the Reply channels table does the same under 768 px.
- `whatsnew`: on a phone the Report a bug tab is hidden while the What's new sheet is open, and is back once it closes.
- From 0.70.5: on a phone the "Cookie choices" chip sits above a bottom left launcher, and a quiz answer that wraps stays under its own words.

## What a brand does

- Every brand: take the tag. No migration of its own.
- Coming from a version before 0.70.4: also add the migrations in `kit-0.70.3.md` and `kit-0.70.4.md`.
- Boook: remove `min-width: 34rem` on `.rw__table` in `src/features/portal/portal.css`, or the Reply channels table stays wider than a phone.
- Ajar: its own `dialog.aknew .akbr-float` line in `src/app/ajar.css` has no use on a phone any more and can go.
