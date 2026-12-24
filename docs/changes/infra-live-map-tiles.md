# Live map: street files and visitor location on the server (REQ-112)

- New job `hub live-map-tiles` and timer `almash-map-tiles` (`infra/lib/tiles.sh`): southern Ontario from OpenStreetMap and a low zoom world from Natural Earth, made on the server by Planetiler, pinned by digest. Ported from the reference platform's `live-map-tiles`; the world file is new.
- Why not Protomaps for the world: its daily files use other layer names, so one map style could not draw both, and it asks sites not to depend on its download links. Natural Earth is public domain and builds in under a minute with 1.5 GB of memory.
- Caddy serves `/live-map/tiles/` from `almash_common`, so every brand site and the hub get it with no change. Zillions does not import that block yet: its own `infra/site.caddy` changes.
- `almash_common` also drops the postal code, metro code, time zone and continent headers from callers that skip Cloudflare.
- `server-dns` has a new action, `location`. The Cloudflare tokens need Zone > Transform Rules > Edit.
- Caddy's container gets a new read only folder, so the infra deploy runs with `up: true`. Caddy restarts once, for a few seconds.
- The server config backup (before each deploy and nightly) reaches the bucket: its archive was made in `/tmp`, which the upload container cannot see, and the log said "uploaded" anyway. A failure now alerts. A real restore downloads into the same folder, so it works too. Test: `infra/tests/config-backup.test.sh`.
