# Kit 0.48.0: Lens always shows a picture, one owner per component (REQ-112)

- Lens, watching a live visitor: the first frame for every new watch carries the page, even when it has not changed since the last copy. Before, a second watch of an unchanged page stayed on "Connecting" for ever. After 20 seconds without a picture the panel says why.
- Lens, heat maps: a small page copy that loaded before the panel listened is drawn too, and a page with no clicks says so.
- `almash-component-rules`: a component name defined in two files, or a fixed width of 320px or more, fails a brand's lint. Brands add it to `npm run lint`.

Test: src/lens/recorder.test.ts, src/lint/component-rules.test.ts
