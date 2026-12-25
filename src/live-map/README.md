# live-map

The Live map: visitors on the site now, today and in the last 7 days, and the leads and orders, on a street map or a globe, with
a list that says the same in words (REQ-112, ported from the reference platform). `LiveMap` is the staff page, `VisitorPulse` the
small card for a home page. No name, email, phone or network address is in it, and a place is rounded to about 1 km.

The street tiles come from the brand's own server at `/live-map/tiles/` (`ontario.pmtiles`, `world.pmtiles`, `status.json`).
Without them the map draws the bundled outlines; without WebGL it draws on a plain canvas. Nothing is loaded from another company.

## Wire it into a brand

1. **Migration.** Copy `sql/live-map.sql.tmpl` as the next numbered migration, after `platform`. Fill `{{TIMEZONE}}`,
   `{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}` as in the other templates, `{{LIVE_TOPIC}}` (the live topic of the
   visitors screen, `visitors`) and `{{LIVE_MAP_STAFF}}` (who may open it besides Admin, over the staff row `s`:
   `s.role in ('sales', 'support')`). In the same file, above it, write `app.live_map_pins(p_from)` from the brand's own leads and
   orders (the columns are in the template's header, an example in `sql/tests/fixtures/live-map-brand.sql`). `title` is what was
   asked for, never a person's name. Add `app.visit_seen(jsonb)`, `app.live_map(jsonb)`, `app.live_map_data()`,
   `app.live_map_pins(timestamptz)` and `app.visit_live_purge()` to the pinned list in `db/tests/02_security.sql`.
   Then copy `sql/live-map-now.sql.tmpl` as the file after it, with the same placeholders (see "A few seconds behind"), and add
   `app.live_map_now()` to the pinned list. A brand that already has the map adds only this one, as its next migration.
2. **Daily job.** Call `select app.visit_live_purge()` once a day: visits older than 8 days go.
3. **The visits.** Where the brand has a beacon route, add one call for each page view, each heartbeat and each goodbye:
   ```ts
   import { visitSeen } from '@almash/kit/live-map/beacon';
   void visitSeen(rpc, { headers: req.headers, event: 'page', path: body.path, session: body.sid, visitor, referrer: body.ref, utm: body.utm, staff }, { skip: PRIVATE, host: 'example.test' });
   ```
   `visitor` is the daily anonymous key the server makes (`security/rate.ts` `addressKey`), the same value the brand stores on a
   lead, so a lead finds its visit. The page must send a heartbeat (`beat`) every 45 seconds while it is on screen: without one a
   reader leaves the map after 2 minutes. A brand with no beacon uses the ready pair instead:
   ```ts
   // src/app/api/visit/route.ts
   export const POST = createVisitRoute({ rpc, visitor: (req) => visitorKey(req), staff: isSignedInStaff, skip: PRIVATE });
   // the public layout's client part, on every route change
   useEffect(() => visitPage(), [pathname]);   // '@almash/kit/live-map/visits'
   ```
   Call it only on public pages. The place comes from Cloudflare's headers (`geoFromHeaders`): turn on the free managed transform
   "Add visitor location headers"; the server must drop these headers from a request that did not come through Cloudflare.
4. **The staff route.**
   ```ts
   // src/app/api/staff/live-map/route.ts
   const map = createLiveMapRoute({ rpc, staff: currentStaff, roles: ['sales', 'support'] });   // '@almash/kit/live-map/server'
   export const GET = map.GET;
   ```
   `staff` reads the brand's own session on every request and returns `{ id, aal, role }`, or null. `roles` is the same list as
   `{{LIVE_MAP_STAFF}}`: the database checks again. One read serves everyone for 20 seconds (the small one for 3); when the database does not answer, the last good
   answer stands in for up to 5 minutes, marked stale. For the hub, the brand's signed internal route answers `await map.read(null)`.
   The contract test checks `GET /live-map` when the brand has it (optional). The hub's Visitors page puts every brand on one map.
   Keep `map` in one module when both routes use it.
5. **The page** (Admin, and each role that got the route):
   ```tsx
   import '@almash/kit/live-map/live-map.css';
   import { LiveMap } from '@almash/kit/live-map/LiveMap';
   import { SOUTHERN_ONTARIO } from '@almash/kit/live-map';
   <LiveMap endpoint="/api/staff/live-map" home={SOUTHERN_ONTARIO} words={{ area: 'Ontario', order: 'Booking', leads: 'Leads and bookings' }} />
   ```
   `home` is what it frames first: `SOUTHERN_ONTARIO`, `CANADA`, `WORLD` or `[west, south, east, north]`. People outside it are
   counted in a chip, and a tap shows everyone. Home pages take `<VisitorPulse endpoint="/api/staff/live-map" href="/admin/live-map" />`.
6. **Colours.** Set any `--lm-*` of `live-map.css` on `.lm`. Light and dark follow the page the map is on; `theme` fixes one.
7. **Build step.** Before `next build`: `almash-live-map-assets public`. It writes `public/live-map/` (2.7 MB, loaded only when a
   map opens): add `/public/live-map/` to `.gitignore`. The middleware must let `/live-map/` through.
8. **CSP.** The kit's policy already fits (`worker-src 'self'`, `connect-src 'self'`, `img-src blob: data:`).

## A few seconds behind

Between two whole reads (every 30 seconds) the page asks `?now=1`: who is on the site at this moment, a read of the open visits only,
every 5 seconds, every 15 when nobody touches the page, never on a hidden tab. A pin moves to its new page, a new visitor gets one, who left
stands as an earlier visit. The answer's `mark` moves when a lead or an order came in: the page then reads everything at once
(`?since=`, which passes by an answer kept from before that moment). `createLiveMapRoute` answers both by itself. Without
`app.live_map_now()` in the database, or with a route of the brand's own that does not know `now`, the page finds out from the
first answer and keeps to the whole read every 30 seconds.

The map draws its bundled outlines at once and puts the street tiles under the pins when they answer; it asks for them again each
minute (then less often) when they do not. When the browser takes the graphics away for 4 seconds it goes on as a plain canvas. When the
connection, the server or the sign-in fails, the pins stay with a line that says why and how old they are; when access ended, they go.
Full screen on a phone moves with one finger.

## The phone app

`npx expo install @maplibre/maplibre-react-native`, add it to `plugins` in app.json and make a new app build. Then either draw
`LiveMap` from `@almash/kit/native-app/LiveMap` (`site`, `data`, `home`, `onOpen`), or give the server's `map` block
`live: { site: 'https://example.test', home, area: 'Ontario', data }`: `Blocks` draws the street map where the app has MapLibre
and the dots of `VisitorMap` where it does not, so older builds keep working. With `ask: '/live-map'` in the block (a route of the app's
API that answers what `map.GET` answers, in the API's `{ ok, data }`, with `now` and `since` passed on) the app's map keeps itself
new like the website's; a component of the brand's own passes `ask={(query) => ...}`.

## Rules it keeps

- The route answers signed-in staff after their second step, checked on every request and again in the database.
- A stored page has no query, and `private` in place of a key that opens a person's page (`track/shared.ts` `storedPath`).
- Bots, staff and private portals are never visits. One address starts at most 40 visits an hour.
- "(c) OpenStreetMap contributors" stays on the map. Licences: `assets/live-map/LICENCES.md`.

The bundled world is rebuilt with `scripts/build-live-map-world.mjs`.
