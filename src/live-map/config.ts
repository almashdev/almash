// The Live map (REQ-112, ported from the reference platform's Live map): where its files are, the areas it can frame and its
// pace. Every file is served by the brand's own site under /live-map: the library, the bundled world and the fonts come with
// the kit (bin almash-live-map-assets), the street tiles from the server. Nothing is ever loaded from another company.

export const MAPLIBRE_VERSION = '5.24.1';
export const PMTILES_VERSION = '4.5.0';
/** The folder on the site; a brand that serves it elsewhere passes `assets` to the components. */
export const ASSETS = '/live-map';
export interface Files { js: string; worker: string; css: string; pmtiles: string; world: string; worldLite: string; basemap: string; regions: string; highways: string; glyphs: string; status: string; ontario: string; worldTiles: string }
export function filesAt(base: string = ASSETS): Files {
  const b = base.replace(/\/$/, '');
  return {
    js: `${b}/maplibre-gl-csp.js`, worker: `${b}/maplibre-gl-csp-worker.js`, css: `${b}/maplibre-gl.css`, pmtiles: `${b}/pmtiles.js`,
    world: `${b}/world.geojson`, worldLite: `${b}/world-lite.geojson`, basemap: `${b}/basemap.geojson`, regions: `${b}/regions.geojson`, highways: `${b}/highways.geojson`,
    glyphs: `${b}/fonts/{fontstack}/{range}.pbf`,
    status: `${b}/tiles/status.json`, ontario: `${b}/tiles/ontario.pmtiles`, worldTiles: `${b}/tiles/world.pmtiles`
  };
}
/** What must be credited on the map: the street data (ODbL) and, on the bundled Ontario detail, the municipal borders (ODbL). */
export const ATTRIBUTION = { text: 'OpenStreetMap contributors', href: 'https://www.openstreetmap.org/copyright', detail: 'Boundaries: Statistics Canada, geoBoundaries (ODbL). World outlines: Natural Earth.' };

/** [west, south, east, north] in degrees. */
export type Bounds = [number, number, number, number];
/** The areas a brand frames first (its `home`). */
export const SOUTHERN_ONTARIO: Bounds = [-80.6, 43.05, -78.3, 44.5];
export const CANADA: Bounds = [-128, 41.7, -56, 60];
export const WORLD: Bounds = [-165, -52, 175, 72];
/** What the street tiles (ontario.pmtiles) cover; outside it the world is the base. */
export const STREETS: Bounds = [-83.6, 41.6, -74.3, 46.6];
/** Framing never comes closer than a city. */
export const FRAME_MAX_ZOOM = 9.6;
export const MAX_ZOOM = 14;
/** From this zoom the Ontario detail is drawn over the world. */
export const DETAIL_ZOOM = 5;

/** A screen asks every 30 seconds (live/poll.ts slows it when nobody touches the page); the server keeps one answer 20 seconds. */
export const REFRESH_MS = 30_000;
export const CACHE_MS = 20_000;
/** Between two whole reads a screen asks only who is on the site now: a small answer every 5 seconds, every 15 when nobody
 *  touches the page, kept 3 seconds on the server for everyone. A lead or an order that came in brings the whole map at once. */
export const NOW_MS = 5000;
export const NOW_IDLE_MS = 15_000;
export const NOW_CACHE_MS = 3000;
/** The database names at most this many people in the small answer. */
export const NOW_MAX = 600;
/** The last good answer stands in for a failed read this long, marked stale. */
export const STALE_MS = 5 * 60_000;
/** Older than this the page says how old its data is. */
export const AGE_NOTE_MS = 90_000;
/** A visitor counts as on the site this long after their last sign of life; the page sends one every 45 seconds. */
export const BEAT_MS = 45_000;

export const inBounds = (lng: number, lat: number, b: Bounds): boolean => lng >= b[0] && lng <= b[2] && lat >= b[1] && lat <= b[3];
export const overlaps = (a: Bounds, b: Bounds): boolean => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** The box that holds `core` and every point. */
export function boundsOf(points: Array<{ lng: number; lat: number }>, core?: Bounds): Bounds | null {
  let b: Bounds | null = core ? [...core] : null;
  for (const p of points) b = b ? [Math.min(b[0], p.lng), Math.min(b[1], p.lat), Math.max(b[2], p.lng), Math.max(b[3], p.lat)] : [p.lng, p.lat, p.lng, p.lat];
  return b;
}
