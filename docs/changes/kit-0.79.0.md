# Kit 0.79.0: the kit's app parts take the brand's corners and typefaces (REQ-113)

What was wrong: in the Zillions app every box is square and every button has the brand's own letters, and the photo picker of the kit stood between them with round corners and the phone's letters. A brand could give the kit its colours only.

What changed: `BrandTheme` has an optional `look`:

- `corner`: the corners of buttons, boxes and sheets; `inner`: of fields and small pictures.
- `words`, `strong`, `button`: the text style of plain words, of labels and headings, and of the words on a button.

Buttons, fields, cards, rows, notes, badges, sheets, the live map, `MultiPhoto` and `UploadTray` use it. A brand that gives no `look` sees no change.

A brand with typefaces of its own: `look: { corner: 0, inner: 0, words: { fontFamily: 'body' }, strong: { fontFamily: 'bold' }, button: { fontFamily: 'sub' } }`. Leave `fontWeight` out when the typeface file is already bold: Android draws the phone's own letters otherwise.

A row of the live map, on the site and in the app, says its kind once: "Order 12", not "Order, Order 12" (`rowWords`).

A bug report of the app that waits on a session that has ended says "Sign in again" and stops trying (`sendBugForm`).

A refused photo has Retry and Remove side by side under its words.
