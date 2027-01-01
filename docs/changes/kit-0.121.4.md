# Kit 0.121.4: what the last part of the full simulation found (REQ-149)

- Guide me's list keeps its own layout inside a site's header: on a phone at Zillions its names were cut off on the left.
- On a touch screen every box has words of 16 px, also where a site sets a smaller size for one box (the assistant, captions, settings), so an iPhone no longer zooms in. A box with `data-big` keeps its size.
- Agents' steps read "To do snooze", not "Todo snooze".
- `check-migrations` refuses a pattern that repeats more than 255 times: PostgreSQL fails on it only when the line runs (it broke the hub's meeting link).
- A brand's steps: take the tag. No migration.
