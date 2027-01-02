# Kit 0.126.2: no wrong sunrise outside Toronto's clock (REQ-070)

- `place-data/sun.ts`, `place-data/blocks.ts`: the daylight card worked out every place on Toronto's clock, so Vancouver in January showed sunrise at 11:02. Sunrise and sunset now show only where the clock is Toronto's (most of Ontario and Quebec). Everywhere else the card shows the length of the day, which is right in every time zone.
- New: `onTorontoTime(slug, lng)` for a brand's own cards.
- Test: `place-data/place-data.test.ts` (Toronto, Vancouver, Kenora, Halifax).
- A brand's steps: take the tag, nothing else.
