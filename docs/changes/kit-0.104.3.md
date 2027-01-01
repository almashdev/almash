# Kit 0.104.3: the app and the website look like one brand (REQ-120)

Found by putting every TokenRocket Admin page beside the same screen in the app.

- **Switches:** green when on, a white knob, on every phone (`Toggle` from `native-app/ui`, also for a screen the brand draws itself). Android drew its own teal.
- **Outlined buttons and choices not picked:** a brand can say their word colour with `look: { quiet: { color } }` in its theme. For a red brand red words read as a warning. Left out, nothing changes.
- **Badges with no tone** are grey, like on the website. They were in the accent colour.
- **Rows:** a badge with a tone colours the row's last words, so "late" is red.
- **An empty part of a page** is a quiet line. Only a page that is one empty list says so in large words in the middle.
- **Live map in the app:** each row says when the visit was. `live.words` carries the brand's words for a lead and an order.
- **Dates:** a date field opens a calendar. It asked people to type "YYYY-MM-DD". A far day can still be typed, and a date nobody has to give can be taken out again.
- **Web addresses in notes and messages** are links, in the app by itself and on the website with `<Linked>` from `@almash/kit/links`. A client who got a link to finished work could not tap it.
- **`KeepPlace`:** a save that adds a row to a list of 8 or more threw the person to the top: the list's count changed and was read as an answer.
- **Named values:** a long value with no space (a contract address) wraps in the web preview too.

**A brand:** take the tag in the app and the site. A red brand sets `look.quiet`. Where the site's Visitors page passes `words`, pass the same in the app's map block. No migration.

- **Investor deck:** dates are written in words ("December 26, 2026").
- **Release of the kit:** two changes merged with the same version published only the first, without a word (0.104.1). The release run fails now and says to raise the version.
