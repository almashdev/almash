# Kit 0.99.12: a sent form is empty, a form keeps its words when the page changes, and long forms are short (REQ-135)

Found by doing whole jobs by hand in the TokenRocket app. All in the app screens the kit draws (`native-app/ViewScreen`, `native-app/Blocks`).

**A sent message stayed in its box.** The client wrote to the team, pressed Send message, read "Message sent", and the words still stood there with the button ready: one more press sent it twice. Now a form takes the page's own values once it was sent and the page was read again, so a message box is empty and a saved setting shows what was saved. Words typed after the press stay. A form that only answers (`reload: false`, an estimate) keeps what was typed, and so does a form that asks for something more after the first press.

**Words could be lost or land in another record.** Blocks were known by their place on the page. When a page was read again and one line had come or gone above a form, the form started empty, or its words stood in the form of the next record. A form now has its own key: its id, what it does and to which record.

**Forty empty boxes.** A proposal form showed 8 lines and 6 milestones at once on a phone. A form may now say `repeat: [{ add: 'Add a line', open: 1, rows: [['line_name_0', 'line_amount_0'], ...] }]`: the used rows show and a button opens the next. Every field is still sent. Older app builds ignore it and show all rows.

**A brand:** Ajar and TokenRocket draw their app pages with these screens and get the first two by taking the tag. `repeat` is a choice of the brand's server (TokenRocket: the proposal and the weekly report).

No migration. Tests: `packages/kit/src/native-app/fields-saved.test.ts`, `block-keys.test.ts`, `form-rows.test.ts`.
