# Kit 0.73.1: investors see the date of every dated release (REQ-113)

`learn/content.ts`: a release note whose title carries its date in words ("December 25, 2026: Bundles") now has that date. Before, only a date written as 2026-12-25 counted, so such a release showed "built, going live soon" although it was live.

Every brand: take the tag, then run `npm run learn:build` and commit the investor updates file if it changed (`learn:check` asks for it). A note with no date at all still shows "built, going live soon": write its date in the title or the text once it is live.
