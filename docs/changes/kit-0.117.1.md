# Kit 0.117.1: the place list takes a tenth of the memory (REQ-049, REQ-074)

- Seen on Dec 31: the website of a brand ended for lack of memory twice in a day and did not answer for 3 to 4 minutes each time. Another brand stood at the same limit.
- Cause: `seo/removed-pages` `retiredPlaces` kept all 265,613 rows of the shared place list, and a brand's server code holds that once for its pages and once more for its routes.
- `retiredPlaces` now works out every answer once and keeps only the answers. All 265,613 answers are the same as before.
- `world-places` `parseTsv`: a slug and a name are copies of their own. A piece cut from the file's text kept the whole text in memory.
- The server tells when a website ended and started again by itself, and when one uses 92% of its memory (`infra/lib/ops.sh`, `almash health`). Before, a minute later nothing showed.
- `bin/sim-hand.mjs`: a finger on the app on the Simulator (tap, type, photo, signature, pictures), also on an opened iPhone Duo, which Maestro cannot touch or see. From CleanGuys, now shared; it is called by a brand's typing step with the app already open on the page (Ajar: apps/ajar-native/scripts/sim/typing/run.sh).
- A brand's steps: raise the kit. Keep the answers once for the process (`globalThis`), not once per bundle. No migration.
