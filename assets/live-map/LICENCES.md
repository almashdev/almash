# The Live map's files and their licences

| File | What | Licence |
|---|---|---|
| maplibre-gl-csp.js, maplibre-gl-csp-worker.js, maplibre-gl.css | MapLibre GL JS 5.24.1 (npm `maplibre-gl`, source map line removed) | BSD 3-Clause, LICENSE-maplibre-gl.txt |
| pmtiles.js | PMTiles 4.5.0 (npm `pmtiles`, source map line removed) | BSD 3-Clause, LICENSE-pmtiles.txt |
| fonts/ | Noto Sans Medium as map glyphs (protomaps/basemaps-assets) | SIL Open Font License 1.1, fonts/OFL.txt |
| world.geojson, world-lite.geojson, basemap.geojson | Natural Earth, simplified (`scripts/build-live-map-world.mjs`) | Public domain |
| regions.geojson | Ontario municipal borders (geoBoundaries, Statistics Canada) and main roads (OpenStreetMap) | ODbL 1.0 |
| highways.geojson | Highways (OpenStreetMap) | ODbL 1.0 |
| tiles/ (on the server, not here) | OpenStreetMap in the OpenMapTiles schema, made with Planetiler | ODbL 1.0 |

The map always shows "(c) OpenStreetMap contributors" with a link to openstreetmap.org/copyright. The derived files above are
offered under the same licence as their source.
