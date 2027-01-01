// The map's style, one for the website and the native app: the world as the base everywhere, and the Ontario street tiles over
// it from DETAIL_ZOOM inside what they cover. Without tiles (status.json missing) the bundled world and Ontario outlines are
// drawn instead, never a blank box and never another company's tiles. Tiles are in the OpenMapTiles schema (Planetiler).
import { DETAIL_ZOOM, STREETS, type Bounds, type Files } from './config.ts';
import type { Palette } from './palette.ts';

export interface TilesReady { ontario: boolean; world: boolean }
export const NO_TILES: TilesReady = { ontario: false, world: false };
/** status.json, written on the server with the tile files: a file counts when it has a size. */
export function readStatus(raw: unknown): TilesReady {
  const s = (raw ?? {}) as Record<string, { bytes?: number } | null | undefined>;
  return { ontario: (s.ontario?.bytes ?? 0) > 0, world: (s.world?.bytes ?? 0) > 0 };
}
export interface StyleOptions {
  files: Files;
  /** which tile files are on the server (status.json) */
  tiles: TilesReady;
  palette: Palette;
  /** the size of a pixel on this screen: 1, and up to 2 on a wall screen */
  scale?: number;
  /** how a tile file is addressed: pmtiles://https://<site>/live-map/tiles/world.pmtiles */
  tileUrl: (path: string) => string;
  /** the bundled Ontario outlines (towns, municipal borders, highways): for a brand whose home is there */
  detail: boolean;
}
const EMPTY = { type: 'FeatureCollection', features: [] };
const box = (b: Bounds) => ({ type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] });
/* eslint-disable @typescript-eslint/no-explicit-any -- a MapLibre style is plain JSON; its types are not installed here */
export function mapStyle(o: StyleOptions): any {
  const { files: f, tiles: t, palette: c } = o, k = o.scale ?? 1;
  const zoom = (...stops: number[]) => ['interpolate', ['linear'], ['zoom'], ...stops.map((x, i) => (i % 2 ? x * k : x))];
  const eq = (key: string, v: unknown) => ['==', ['get', key], v], cls = (...v: string[]) => ['in', ['get', 'class'], ['literal', v]];
  const near = t.ontario || o.detail;
  const away = ['!', ['within', box(STREETS)]];
  const name = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
  const halo = { 'text-halo-color': c.halo, 'text-halo-width': 1.4 * k };
  /** a name stands beside its place, so a pin on a city never covers it */
  const beside = { 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': 0.75, 'text-justify': 'auto' };
  const text = (size: unknown, extra: object = {}) => ({ 'text-font': ['noto-medium'], 'text-size': size, 'text-max-width': 8, 'text-padding': 4 * k, ...extra });
  const layers: any[] = [
    { id: 'base', type: 'background', paint: { 'background-color': t.world ? c.land : c.water } },
    // ---- the world: the server's tiles, or the bundled outlines
    ...(t.world ? [
      { id: 'w-water', type: 'fill', source: 'world', 'source-layer': 'water', paint: { 'fill-color': c.water } },
      { id: 'w-shore', type: 'line', source: 'world', 'source-layer': 'water', paint: { 'line-color': c.shore, 'line-width': 0.7 * k } },
      { id: 'w-road', type: 'line', source: 'world', 'source-layer': 'transportation', minzoom: 5, filter: cls('motorway', 'trunk'), paint: { 'line-color': c.highway, 'line-width': zoom(5, 0.4, 10, 1.4), 'line-opacity': 0.6 } },
      { id: 'w-region', type: 'line', source: 'world', 'source-layer': 'boundary', minzoom: 2.5, filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.border, 'line-width': 0.6 * k, 'line-opacity': 0.6, 'line-dasharray': [3, 2] } },
      { id: 'w-country', type: 'line', source: 'world', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.border, 'line-width': zoom(1, 0.6, 6, 1.2) } }
    ] : [
      { id: 'w-land', type: 'fill', source: 'world', filter: eq('k', 'land'), paint: { 'fill-color': c.land } },
      { id: 'w-shore', type: 'line', source: 'world', filter: eq('k', 'land'), paint: { 'line-color': c.shore, 'line-width': 0.8 * k } },
      { id: 'w-lake', type: 'fill', source: 'world', filter: eq('k', 'lake'), paint: { 'fill-color': c.water, 'fill-outline-color': c.shore } },
      { id: 'w-region', type: 'line', source: 'world', minzoom: 2.5, filter: eq('k', 'province'), paint: { 'line-color': c.border, 'line-width': 0.6 * k, 'line-opacity': 0.6, 'line-dasharray': [3, 2] } },
      { id: 'w-country', type: 'line', source: 'world', filter: eq('k', 'border'), paint: { 'line-color': c.border, 'line-width': zoom(1, 0.6, 6, 1.2) } }
    ]),
    // ---- southern Ontario: a clean sheet over the world's rough lakes, then the fine detail
    ...(near ? [{ id: 'near-land', type: 'fill', source: 'near', minzoom: DETAIL_ZOOM, paint: { 'fill-color': c.land, 'fill-antialias': false } }] : []),
    ...(o.detail ? [{ id: 'muni', type: 'fill', source: 'regions', minzoom: DETAIL_ZOOM, filter: eq('k', 'muni'), paint: { 'fill-color': c['land-2'], 'fill-antialias': false } }] : []),
    ...(t.ontario ? [
      { id: 'park', type: 'fill', source: 'streets', 'source-layer': 'park', minzoom: 8, paint: { 'fill-color': c.park, 'fill-opacity': 0.7 } },
      { id: 'water', type: 'fill', source: 'streets', 'source-layer': 'water', minzoom: DETAIL_ZOOM, paint: { 'fill-color': c.water } },
      { id: 'waterway', type: 'line', source: 'streets', 'source-layer': 'waterway', minzoom: 9, paint: { 'line-color': c.water, 'line-width': k } },
      { id: 'shore', type: 'line', source: 'streets', 'source-layer': 'water', minzoom: DETAIL_ZOOM, paint: { 'line-color': c.shore, 'line-width': 0.9 * k } }
    ] : o.detail ? [
      { id: 'water', type: 'fill', source: 'basemap', minzoom: DETAIL_ZOOM, filter: ['all', eq('k', 'water'), ['==', ['geometry-type'], 'Polygon']], paint: { 'fill-color': c.water } },
      { id: 'shore', type: 'line', source: 'basemap', minzoom: DETAIL_ZOOM, filter: eq('k', 'water'), paint: { 'line-color': c.shore, 'line-width': 0.9 * k } }
    ] : []),
    ...(o.detail ? [
      { id: 'border-muni', type: 'line', source: 'regions', minzoom: 7, filter: ['all', eq('k', 'border'), eq('lvl', 'muni')], paint: { 'line-color': c.border, 'line-width': 0.8 * k, 'line-opacity': 0.55, 'line-dasharray': [2, 2] } },
      { id: 'border-region', type: 'line', source: 'regions', minzoom: 6, filter: ['all', eq('k', 'border'), eq('lvl', 'region')], paint: { 'line-color': c.border, 'line-width': zoom(7, 1, 11, 1.5), 'line-opacity': 0.8 } }
    ] : []),
    ...(t.ontario ? [
      { id: 'road-minor', type: 'line', source: 'streets', 'source-layer': 'transportation', minzoom: 10.5, filter: ['all', cls('minor', 'tertiary'), ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': c.road, 'line-width': zoom(10.5, 0.4, 14, 1.8) } },
      { id: 'road-main', type: 'line', source: 'streets', 'source-layer': 'transportation', minzoom: 8.5, filter: ['all', cls('primary', 'secondary'), ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': c['road-2'], 'line-width': zoom(8.5, 0.5, 14, 2.4) } },
      { id: 'highway', type: 'line', source: 'streets', 'source-layer': 'transportation', minzoom: DETAIL_ZOOM, filter: cls('motorway', 'trunk'), layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': c.highway, 'line-width': zoom(6, 0.6, 11, 2, 14, 3.4) } },
      { id: 'highway-name', type: 'symbol', source: 'streets', 'source-layer': 'transportation_name', minzoom: 8.6, filter: cls('motorway', 'trunk'), layout: text(10 * k, { 'symbol-placement': 'line', 'symbol-spacing': 420 * k, 'text-field': ['coalesce', ['get', 'ref'], ['get', 'name']] }), paint: { 'text-color': c['label-2'], ...halo } },
      { id: 'street-name', type: 'symbol', source: 'streets', 'source-layer': 'transportation_name', minzoom: 12.5, filter: cls('primary', 'secondary', 'tertiary', 'minor'), layout: text(10.5 * k, { 'symbol-placement': 'line', 'text-field': name }), paint: { 'text-color': c['label-2'], ...halo } }
    ] : o.detail ? [
      { id: 'road-far', type: 'line', source: 'basemap', minzoom: DETAIL_ZOOM, filter: eq('k', 'road'), paint: { 'line-color': c['road-2'], 'line-width': zoom(7, 0.7, 11, 1.2) } },
      { id: 'road-main', type: 'line', source: 'regions', minzoom: 8, filter: eq('k', 'arterial'), paint: { 'line-color': c['road-2'], 'line-width': zoom(8, 0.6, 11, 1.3) } },
      { id: 'highway', type: 'line', source: 'highways', minzoom: DETAIL_ZOOM, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': c.highway, 'line-width': zoom(6, 0.8, 11, 2.4) } }
    ] : []),
    // ---- where people crowd
    { id: 'heat', type: 'heatmap', source: 'heat', layout: { visibility: 'none' }, paint: {
      'heatmap-weight': ['get', 'w'], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 11, 1.4], 'heatmap-radius': zoom(0, 16, 6, 34, 11, 70), 'heatmap-opacity': 0.7,
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, fade(c.visitor, 0), 0.25, fade(c.visitor, 0.35), 0.6, fade(c.warm, 0.5), 1, fade(c.hot, 0.65)] } },
    // ---- names: the world's outside the detail, Ontario's own inside it
    ...names('w', near ? { maxzoom: DETAIL_ZOOM } : {}, null), ...(near ? names('w2', { minzoom: DETAIL_ZOOM }, away) : []),
    ...(t.ontario ? [
      { id: 'towns', type: 'symbol', source: 'streets', 'source-layer': 'place', minzoom: 7, filter: ['any', ['all', cls('town', 'village'), ['>=', ['zoom'], 8]], ['all', cls('suburb'), ['>=', ['zoom'], 10.5]]], layout: text(11.5 * k, { ...beside, 'text-field': name, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 50] }), paint: { 'text-color': c['label-2'], ...halo } },
      { id: 'cities', type: 'symbol', source: 'streets', 'source-layer': 'place', minzoom: DETAIL_ZOOM, filter: cls('city'), layout: text(zoom(5, 11, 10, 16), { ...beside, 'text-field': name, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 50] }), paint: { 'text-color': c.label, ...halo } }
    ] : o.detail ? [
      { id: 'towns', type: 'symbol', source: 'regions', minzoom: 8, filter: eq('k', 'town'), layout: text(11.5 * k, { ...beside, 'text-field': ['get', 'name'], 'symbol-sort-key': ['get', 'rank'] }), paint: { 'text-color': c['label-2'], ...halo } },
      { id: 'cities', type: 'symbol', source: 'basemap', minzoom: DETAIL_ZOOM, filter: eq('k', 'city'), layout: text(['interpolate', ['linear'], ['zoom'], 5, 11 * k, 10, 15.5 * k], { ...beside, 'text-field': ['get', 'name'], 'symbol-sort-key': ['get', 'rank'] }), paint: { 'text-color': c.label, ...halo } }
    ] : [])
  ];
  function names(id: string, range: object, where: unknown): any[] {
    const all = (...x: unknown[]) => ['all', ...x, ...(where ? [where] : [])];
    return t.world ? [
      { id: `${id}-city`, type: 'symbol', source: 'world', 'source-layer': 'place', ...range, filter: all(cls('city', 'town'), ['any', ['<=', ['coalesce', ['get', 'rank'], 50], 1], ['all', ['<=', ['coalesce', ['get', 'rank'], 50], 3], ['>=', ['zoom'], 2.5]], ['>=', ['zoom'], 4]]), layout: text(zoom(3, 10.5, 9, 15), { ...beside, 'text-field': name, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 50] }), paint: { 'text-color': c.label, ...halo } },
      { id: `${id}-land`, type: 'symbol', source: 'world', 'source-layer': 'place', ...range, filter: all(cls('country')), layout: text(zoom(1, 10, 5, 14), { 'text-field': name, 'text-transform': 'uppercase', 'text-letter-spacing': 0.08, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 50] }), paint: { 'text-color': c['label-2'], ...halo } }
    ] : [
      { id: `${id}-city`, type: 'symbol', source: 'world', ...range, filter: all(eq('k', 'city'), ['any', ['<=', ['get', 'rank'], 1], ['all', ['<=', ['get', 'rank'], 2], ['>=', ['zoom'], 2.5]], ['all', ['<=', ['get', 'rank'], 3], ['>=', ['zoom'], 4]], ['>=', ['zoom'], 5]]),
        layout: text(zoom(1, 10, 9, 15), { ...beside, 'text-field': ['get', 'name'], 'symbol-sort-key': ['get', 'rank'] }), paint: { 'text-color': c.label, ...halo } }
    ];
  }
  return {
    version: 8, glyphs: f.glyphs,
    sources: {
      world: t.world ? { type: 'vector', url: o.tileUrl(f.worldTiles) } : { type: 'geojson', data: f.world },
      ...(near ? { near: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: box(STREETS) } } } : {}),
      ...(t.ontario ? { streets: { type: 'vector', url: o.tileUrl(f.ontario) } } : {}),
      ...(o.detail ? { regions: { type: 'geojson', data: f.regions } } : {}),
      ...(o.detail && !t.ontario ? { basemap: { type: 'geojson', data: f.basemap }, highways: { type: 'geojson', data: f.highways } } : {}),
      heat: { type: 'geojson', data: EMPTY }
    },
    layers
  };
}
/** An rgb() or #rrggbb colour with an alpha. */
export function fade(colour: string, a: number): string {
  const h = /^#([0-9a-f]{6})$/i.exec(colour)?.[1];
  const [r, g, b] = h ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : (colour.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
  return `rgba(${r},${g},${b},${a})`;
}
