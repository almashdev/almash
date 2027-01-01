# Kit 0.121.9: the finger presses rows, tabs and switches (REQ-120)

- `assets/sim-hand/Hand.swift` looked only for buttons. To the iPhone a row that opens a page is a link, a chip or a tab is another kind and a switch is its own, so a film or a test could not follow a person's way through an app. `tap` and `press` now find them all; a button with the same words still comes first.
- Only the test tool changes. A brand takes the tag before its next film.
