# Kit 0.70.0: photos and a nicer look for the widgets (REQ-120)

The owner asked for widgets that follow the design kit and have photos where relevant.

- `Board.lead.pic` and `BoardRow.pic`: the public photo of the thing, an address on the brand's own site (`picOk`). `safeGlance` takes out any other address and keeps the row.
- `widgetPictures(site)` (`native-app/glance-pictures`): reads each small photo once with no sign-in and hands it to the widget. Sign-out deletes them. It never holds the widget longer than 6 seconds.
- Home Screen sizes: the photo beside the first thing, a small one on each row, the rows of the large size on a raised panel, a soft fall between the brand's two card colours.
- A tinted or clear Home Screen: shapes are see-through and photos lose their colour. Before, a row's icon stood on a solid circle of its own colour there.
- The Lock Screen sizes, the card and the Dynamic Island are unchanged and never show a photo.

A brand that has `glance`: take the version, add `pictures: widgetPictures(site)` to `createGlance`, set `pic` where the thing has a public photo (listing, property, product, garment, phone model), release the website, then the app. An app without this version leaves `pic` alone. A brand with nothing to show sets no `pic` and still gets the new look.

Checked with the unit tests of the drawing code. How the photos look on the Simulator is checked with the first brand that takes it.
