# @almash/kit/place-data (REQ-081, REQ-082)

The shared neighbourhood data layer. A brand lists the block ids it wants; `placeBoard(makeCtx(place, nearby), ids)` returns the
`VizSection` cards for `VizBoard` (see seo-viz) and the sources to print. A block with no real data for the place is skipped.

Rules: every value carries a source (a block with none throws); a place with no row of its own may use its parent's row and
the card says so; nothing is guessed. Our own data (jobs, bookings) is added only as counts of 5 or more, with no addresses.

## Datasets
`data/place-data/<id>.json` = `{ id, source: { name, url, licence, vintage }, rows: { <place slug>: {...} } }`. Missing file = hidden block.
Ingestion scripts run where the network exists (the server), never in a brand build.

| id | fields per row |
|---|---|
| census | population, density, growth, medianAge, ageShare{}, dwellingShare{}, ownerShare, builtShare{}, medianIncome, lowIncome, languageShare{}, commuteShare{} (StatCan Census 2021) |
| climate | tempC[12], precipMm, snowCm (Environment Canada normals 1991 to 2020) |

Computed with no dataset: `daylight` (NOAA solar method), `nearby` (GeoNames). More blocks follow the list in
/mnt/project-files/seo-data-per-brand.md (approved Dec 6): add a block in `blocks.ts` with its dataset id and a test.

Computed with no dataset (rule, cited): `holidays` = Ontario public holidays for the current year (Ontario places only; dates from the Employment Standards Act rules, Easter by the Meeus method).
`observances` = Canadian Heritage fixed-date heritage months and cultural days (Canadian places). `bylaws` dataset = official by-law page per city (32 cities: 28 Ontario plus Vancouver, Calgary, Winnipeg, Halifax; search-verified Dec 7); a neighbourhood falls back to its city. More cities: add a row only from the city's own site.

State (Dec 7): census (1,383 places) and climate (1,870 places) are loaded. Not built, needs a source we can reach from the server: cultural calendar by language (census only has English/French/other, so no per-language match) and local bylaws (need one verified URL per city; never guessed).
