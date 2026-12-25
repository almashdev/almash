# Kit 0.77.0: the kit's app parts take the brand's corners and typefaces (REQ-113)

What was wrong: in the Zillions app every box is square and every button has the brand's own letters, and the photo picker of the kit stood between them with round corners and the phone's letters. A brand could give the kit its colours only.

What changed: `BrandTheme` has an optional `look`:

- `corner`: the corners of buttons, boxes and sheets; `inner`: of fields and small pictures.
- `words`, `strong`, `button`: the text style of plain words, of labels and headings, and of the words on a button.

Buttons, fields, cards, notes, badges, sheets, `MultiPhoto` and `UploadTray` use it. A brand that gives no `look` sees no change.

A brand with typefaces of its own: `look: { corner: 0, inner: 0, words: { fontFamily: 'body' }, strong: { fontFamily: 'bold' }, button: { fontFamily: 'sub' } }`. Leave `fontWeight` out when the typeface file is already bold: Android draws the phone's own letters otherwise.
