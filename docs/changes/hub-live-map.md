# Hub: one live map of every business (REQ-112)

No migration.

- Visitors shows one map with the people of every business the signed-in person belongs to, each business in its own colour, with a filter per business.
- The hub reads each business's signed `GET /internal/v1/live-map` at once, 2.5 seconds each, as the signed-in person. Answers are kept 20 seconds; the last good one stands in for up to 5 minutes and is marked old.
- A business without the route is named under the map as "Not connected yet" and keeps its table below. One that is slow, down or answers something else never breaks the page.
- Links open the business's own portal. A link to any other site is dropped.
- The hub build copies the map's files to `public/live-map` (`packages/kit/bin/live-map-assets.mjs`). Street tiles come from the server; without them the bundled map is drawn.
- The dot of the parent company is a lighter grey, so it shows on the dark theme.
- Kit 0.56.0: a person with several leads counts once as being on the site; a beat carries the place, source and device, so a visit that starts with a beat is on the map; list rows start with the brand's name when there is one; map buttons are 44 px on a phone; the contract test checks `GET /live-map` when it is there.
