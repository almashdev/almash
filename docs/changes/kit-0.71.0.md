# Kit 0.71.0: choose what the widget shows (REQ-120)

- **Edit Widget > Show.** `GlanceView.more` holds up to six named boards of the same person. On an iPhone the person holds the widget, taps Edit Widget and picks one; Automatic is the board the server puts first. The app fills the list after each read and leaves only Automatic after sign-out. Android draws the first board.
- **The chip.** `board.chip` says the one thing that needs somebody ("2 late"), raised in the corner of the three Home Screen sizes.
- **An ended card goes.** Apple ends a card after 8 hours and may leave it on the Lock Screen up to 4 more. expo-widgets no longer lists it then, so the app could not take it away. Now it goes each time the app reads its cards.
- **`almash-check-ipa`.** Run it on the signed store build before the upload.

What a brand does: take the version and make a new app build. Then, on the server, add `chip` and `more` to the views of the roles that have something to choose (`src/glance/README.md`). A view without them works as before. An app build from before 0.71.0 ignores both.

Not yet seen on a Simulator.
