# Kit 0.121.14: the chat's line never stays over a button of the page (REQ-145)

Released in 0.121.16, together with the iPhone Duo fix.

Seen live at 375 px: the line waits at the top of a page where it would cover the main button, comes after a scroll, and then lay over that button when the visitor scrolled back up.

- `src/chat/Nudge.tsx`: the line hides while a button of the page is under it and comes back half a second after the button is free. A line whose own button has the focus stays.
- A field or a send button under the line still ends it, as before.
- No migration, no setting. A site gets it with the kit.
