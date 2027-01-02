# Kit 0.121.35: in the app, the answer to a button low on a page is in view (REQ-149)

- `native-app/rn/ViewScreen.tsx`: the answer to a button or a form was drawn at the top of the page only. Low on a long page a person pressed "Publish" and saw nothing. Once the page is scrolled down, the answer now stands as a card under the bar.
- A good answer leaves after 6 seconds. A refusal stays until it is tapped or the next button is pressed. At the top of a page nothing changed.
- `native-app/rn/PullActions.tsx`: `over` (stands over the rows, under the bar) and `deep` (true while the top of the list is out of sight).
- Found on an iPhone film of a lister adding an item. Looked at in a browser build of that app at 390 px: "Still needed: ..." after Publish, "Saved." after Save, gone 6 seconds later.
- A brand's steps: take this tag in the app and build it again. No migration.
