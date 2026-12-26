# Kit 0.99.5: a second save shows its result, and the Chat button steps aside while you type (REQ-135)

**Fault.** On a page that answers with `?ok=1`, the second save on the same page said "Saved." over the old values: a note was stored and the page still read "No notes yet.", so a person writes it again.

**Fix.** `ui/said` `SaidOnce` reads the page again after it says "Saved.". Checked on almash.ca: three notes in a row, each shown at once.

**Fault.** On a phone the Chat button lay over the message box of the contact form and over the end of its line while a person typed.

**Fix.** On a touch screen the button is hidden while a field of the page has the cursor, and comes back when the person leaves the field. The chat itself is not touched: its own fields stand outside `main`. A browser without `:has()` keeps the button as before.

**Fault.** On a phone the Report a bug tab lay over the first letters of a pop-up's title and labels ("ote", "lose").

**Fix.** The tab stands just above the pop-up, or below it. Beside a pop-up that fills the whole height it stays at the left edge.

**A brand:** takes this version. Nothing else, when its page content stands in `<main>`.
