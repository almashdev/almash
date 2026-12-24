# Kit: the Live map (REQ-112, REQ-001)

Every brand's staff can see who is on the site now on a real street map, with the place, the page and the lead level.

- `live-map`: `LiveMap` (street map and globe, layers, hot spots, clusters, full screen for a TV, a list beside it, a card for
  each pin), `VisitorPulse` for home pages, the staff route, the visits route and the place from Cloudflare's headers.
- `sql/live-map.sql.tmpl`: `app.visit_live` (row security on, the server only, kept 8 days), `app.visit_seen`, `app.live_map`
  (staff after the second step), `app.live_map_data` (the signed route to the hub), `app.visit_live_purge`.
- `almash-live-map-assets public` copies the map's files into the site at build. No other company is asked for anything.
- `native-app/LiveMap`: the same map in the phone app with `@maplibre/maplibre-react-native` (optional). The `map` block takes `live`.
- `track/shared.ts` also masks the key after reset, reset-password, verify, invite, token, unsubscribe, magic and magic-link.
- Fixed against the reference: outside Ontario the world is always under the street tiles, and people outside the frame are
  counted and one tap away.

Each brand wires it in its own release: `packages/kit/src/live-map/README.md`. The street tiles are the server's part; without
them the map draws its own outlines.
