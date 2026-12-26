# Kit 0.99.2: the page stays where the person is (REQ-135)

**Fault 1.** Where a form's action answers with a redirect to its own page, the framework scrolls to the top after every press. In Boook a
cleaner who ticked 12 lines was thrown up the page 12 times. TokenRocket's staff pages and the almash.ca staff pages answer the same way.

**Fix.** `<KeepPlace />` from `@almash/kit/ui/keep-place`, mounted once in a layout. The page stays where it is, unless the answer is written
in the page itself (`role="alert"` or `role="status"` in `main`, not a floating note), or the person moved on.

**Fault 2.** A field the browser jumps to, such as a tick box that was forgotten, could stay hidden under a bar fixed at the top.

**Fix.** `ui/button-motion.css` gives every field room above and below. A brand that imports the file does nothing.

**Fault 3.** A refused form came back empty. An owner who put a highest price below the lowest lost the whole description of the place.

**Fix.** The same `<KeepPlace />` puts back what was typed when the page answers with a refusal (`role="alert"` in `main`). It is kept in memory
for ten seconds, never stored, and never for a password or a file.

**Fault 4.** On a phone a choice was a 13 px dot in a 24 px row: two choices under each other were hard to hit.

**Fix.** `ui/button-motion.css`: on a touch screen the box is 20 px and its row 44 px. A brand's own size still wins.

**What a brand does.** Boook, TokenRocket and almash.ca: put `<KeepPlace />` in the portal layout and in the layout of the customer pages. The
others: nothing, unless an action redirects to its own page.

Checked in Boook on a phone, on a local copy: 12 ticks with the page still, a refusal still shown at the top, the tick box 96 px below the top,
and the owner's property form refused twice in a row with every field kept, then saved.
