// The Live map on WebGL (MapLibre GL JS, loaded from this site only when a map opens). The street map and the globe come from
// style.ts; the pins are drawn here: a dot for a visitor, a ring for a lead, a dot in a white ring for an order, a count bubble
// where they crowd (model.clusterPins), a soft breath on people who are on the site, one ripple for a new one. canvas.ts draws
// the same on a plain canvas when the browser has no WebGL; both answer to the MapView interface.
import { DETAIL_ZOOM, FRAME_MAX_ZOOM, MAX_ZOOM, STREETS, type Bounds, type Files } from './config.ts';
import { clusterPins, spiderOffsets, splitZoom, spread, type Cluster, type ClusterIn } from './model.ts';
import { mapStyle, NO_TILES, readStatus, type TilesReady } from './style.ts';
import { pinColour, type Palette, type PinLook } from './palette.ts';

export interface PinSpec extends PinLook { id: string; lng: number; lat: number; /** who takes a bubble's colour */ score: number }
export interface Spot { x: number; y: number; w: number; h: number }
export type ViewMode = 'home' | 'world' | 'globe';
export interface MapEvents {
  /** a pin was pressed (and where it is in the box), or the empty map */
  select(id: string | null, at: Spot | null): void;
  /** the view settled: what it shows now (null on the globe) */
  moved(view: Bounds | null): void;
  /** the view is moving: an open card goes along (spotOf) */
  moving?(): void;
  /** the browser took the graphics away and did not give them back: the caller draws the canvas map instead */
  lost?(): void;
}
export interface MapOptions { files: Files; home: Bounds; detail: boolean; palette: Palette; /** pixel size: 1, up to 2 on a wall screen */ scale: number; /** a wall screen never moves by hand */ wall: boolean; /** full screen on a phone: one finger moves the map, there is no page to scroll */ full?: boolean }
export interface MapView {
  start(): Promise<boolean>;
  destroy(): void;
  setPins(pins: PinSpec[]): void;
  setHeat(on: boolean): void;
  /** frames the home area, everyone, or turns the globe */
  view(mode: ViewMode): void;
  zoomBy(n: number): void;
  /** brings a pin (or a place) to the middle; a pin's card opens */
  focus(id: string): void;
  flyTo(lng: number, lat: number): void;
  restyle(p: Palette): void;
  /** where a pin is in the box now; null on the globe or when it is not drawn */
  spotOf(id: string): Spot | null;
}
/** How soon the street tiles are asked for again after they did not answer; the bundled map is drawn meanwhile. */
export const TILES_AGAIN_MS = 60_000;
/** Pins closer than this many pixels gather into one bubble; from CLUSTER_UNTIL up they never do. */
export const CLUSTER_UNTIL = 12.5;
export const radiusAt = (z: number, k: number) => (z >= CLUSTER_UNTIL ? 0 : (z < 10 ? 34 : 28) * k);
/** A finger is about this wide (pixels round the press that still count as the pin). */
export const REACH = 16;
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clusterIn = (p: PinSpec, c: Palette): ClusterIn => ({ id: p.id, lng: p.lng, lat: p.lat, hot: p.level === 'hot', score: p.score, colour: pinColour(p, c) });
/** Who is alone and who is in a bubble at this zoom; `open` is a bubble opened on the spot (its members stand round it). */
export function groupPins(pins: PinSpec[], c: Palette, zoom: number, k: number, open: Set<string>) {
  const g = clusterPins(pins.filter((p) => !open.has(p.id)).map((p) => clusterIn(p, c)), 512 * 2 ** zoom, radiusAt(zoom, k));
  const alone = new Set([...g.singles.map((s) => s.id), ...open]);
  return { clusters: g.clusters, lone: pins.filter((p) => alone.has(p.id)) };
}
export function hasWebGL(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
/** The zoom at which a globe fills most of a box w by h, its middle at latitude `lat` (MapLibre looks at it from 1.5 heights away,
 *  which makes it a little smaller than its radius). */
export function globeZoom(w: number, h: number, lat: number): number {
  const seen = 0.45 * Math.min(w, h), far = 1.5 * h, r = seen * seen / far + seen * Math.sqrt((seen / far) ** 2 + 1);
  return Math.log2((r * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);
}
/** On a phone the card covers the lower half: an opened pin stands this many pixels above the middle. */
export const cardLift = (w: number, h: number) => (w < 640 ? Math.round(h * 0.29) : 0);

/* eslint-disable @typescript-eslint/no-explicit-any -- MapLibre is loaded at run time from this site; its types are not installed */
const script = (src: string) => new Promise<void>((ok, no) => {
  const s = document.createElement('script');
  s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => { s.remove(); no(new Error(src)); };
  document.head.appendChild(s);
});
let library: Promise<any> | null = null;
/** MapLibre from this site, once a page; null when it cannot load. */
function loadLibrary(f: Files): Promise<any> {
  const w = window as any;
  if (w.maplibregl) return Promise.resolve(w.maplibregl);
  library ??= (async () => {
    if (!document.querySelector(`link[href="${f.css}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = f.css; document.head.appendChild(l); }
    await script(f.js);
    w.maplibregl.setWorkerUrl(f.worker);
    return w.maplibregl;
  })().catch(() => { library = null; return null; });
  return library;
}
/** Which tile files this site has (status.json, written with them on the server). Null when the server did not say. */
export async function tilesReady(f: Files): Promise<TilesReady | null> {
  try {
    const r = await fetch(f.status, { signal: AbortSignal.timeout(5000) });
    return r.ok ? readStatus(await r.json()) : r.status === 404 ? NO_TILES : null;
  } catch { return null; }
}
const collection = (features: unknown[]) => ({ type: 'FeatureCollection', features });
const point = (lng: number, lat: number, properties: object) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties });

export class MapEngine implements MapView {
  private ml: any = null;
  private map: any = null;
  private tiles: TilesReady = NO_TILES;
  private pins: PinSpec[] = [];
  private seen: Set<string> | null = null;
  private heat = false;
  private mode: ViewMode = 'home';
  /** once a person moves the map, new pins never move it back */
  private held = false;
  private bubbles = new Map<string, Cluster>();
  private spider: { ids: string[]; at: [number, number]; zoom: number } | null = null;
  private key = '';
  private frames: number[] = [];
  private sway = 0;
  private dead = false;
  private watch: Array<{ disconnect(): void }> = [];
  /** the map while the browser has its graphics back in hand */
  private away: any = null;
  private awake = true;
  private timers: Record<'tiles' | 'lost', ReturnType<typeof setTimeout> | undefined> = { tiles: undefined, lost: undefined };
  private wait = TILES_AGAIN_MS;

  private box: HTMLElement;
  private ev: MapEvents;
  private o: MapOptions;
  constructor(box: HTMLElement, ev: MapEvents, o: MapOptions) { this.box = box; this.ev = ev; this.o = o; }

  async start(): Promise<boolean> {
    // the bundled map is drawn at once; the street tiles go under the pins when they answer. Answers that are there by the
    // time the library is are used from the first picture
    const asked = tilesReady(this.o.files);
    let early: TilesReady | null | undefined;
    void asked.then((t) => { early = t; });
    const ml = await loadLibrary(this.o.files);
    if (!ml || this.dead) return false;
    this.ml = ml;
    if (early) this.tiles = await this.withReader(early);
    if (this.dead) return false;
    try {
      const h = this.o.home, touch = matchMedia('(pointer: coarse)').matches;
      const map = new ml.Map({
        container: this.box, style: this.style(), bounds: [[h[0], h[1]], [h[2], h[3]]], fitBoundsOptions: { padding: 16 * this.o.scale, maxZoom: FRAME_MAX_ZOOM },
        attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, minZoom: -1.5, maxZoom: MAX_ZOOM, fadeDuration: 0,
        // the whole world fits on a phone: MapLibre alone would stop zooming out once the world is as tall as the box
        transformConstrain: (at: any, zoom: number) => ({ center: new ml.LngLat(at.lng, Math.max(-80, Math.min(80, at.lat))), zoom: Math.max(-1.5, Math.min(MAX_ZOOM, zoom ?? 0)) }),
        // on a phone one finger scrolls the page and two move the map
        cooperativeGestures: touch && !this.o.wall && !this.o.full,
        ...(this.o.wall ? { interactive: false } : {})
      });
      map.touchZoomRotate?.disableRotation?.();
      const seen = new Set<string>();
      map.on('sourcedata', (e: any) => { if (e.tile) seen.add(e.sourceId); });
      map.on('error', (e: any) => {
        this.box.dataset.error = String(e?.error?.message ?? 'error').slice(0, 200);
        // a tile file that does not answer (moved, cut off): the bundled outlines take its place at once
        const s = e?.sourceId === 'streets' ? 'ontario' : e?.sourceId === 'world' ? 'world' : null;
        if (s && this.tiles[s] && !seen.has(e.sourceId)) { this.tiles = { ...this.tiles, [s]: false }; this.setStyle(); this.askAgain(); }
      });
      const ok = await new Promise<boolean>((done) => { const t = setTimeout(() => done(false), 20_000); map.once('style.load', () => { clearTimeout(t); done(true); }); });
      if (!ok || this.dead) { map.remove(); return false; }
      this.map = map;
      this.box.dataset.tiles = this.tiles.ontario ? 'streets' : this.tiles.world ? 'world' : 'bundled';
      this.addPins();
      this.wire();
      this.breathe();
      // cards and side lists change the box after the map started
      if (typeof ResizeObserver !== 'undefined') { const r = new ResizeObserver(() => { if (!this.held && !this.dead) this.frame(0); }); r.observe(this.box); this.watch.push(r); }
      if (typeof IntersectionObserver !== 'undefined') { const i = new IntersectionObserver((x) => { this.awake = !!x[x.length - 1]?.isIntersecting; }); i.observe(this.box); this.watch.push(i); }
      if (early) this.told(early); else void asked.then((t) => this.told(t));
      return true;
    } catch (e) { this.box.dataset.error = String(e instanceof Error ? e.message : e).slice(0, 200); this.map?.remove(); this.map = null; return false; }
  }
  destroy() {
    this.dead = true; this.frames.forEach(cancelAnimationFrame); cancelAnimationFrame(this.sway); clearTimeout(this.timers.tiles); clearTimeout(this.timers.lost);
    this.watch.forEach((w) => w.disconnect()); (this.map ?? this.away)?.remove(); this.map = this.away = null;
  }
  /** The tile files' reader, loaded only when there are any; without it there are none. */
  private async withReader(t: TilesReady): Promise<TilesReady> {
    if (!t.ontario && !t.world) return t;
    try {
      const w = window as any;
      if (!w.pmtiles) await script(this.o.files.pmtiles);
      if (!w.__almashPmtiles) { this.ml.addProtocol('pmtiles', new w.pmtiles.Protocol().tile); w.__almashPmtiles = true; }
      return t;
    } catch { this.askAgain(); return NO_TILES; }
  }
  private askAgain() {
    if (this.dead) return;
    clearTimeout(this.timers.tiles);
    this.timers.tiles = setTimeout(() => void tilesReady(this.o.files).then((t) => this.told(t)), this.wait);
    this.wait = Math.min(this.wait * 2, 15 * 60_000);
  }
  /** What the server said about its tiles; no answer is asked again, a site without tiles is not. */
  private async told(t: TilesReady | null) {
    if (this.dead) return;
    if (!t) return this.askAgain();
    const next = await this.withReader(t);
    if (this.dead || (next.ontario === this.tiles.ontario && next.world === this.tiles.world)) return;
    this.tiles = next;
    this.setStyle();
  }

  private style() {
    return mapStyle({ files: this.o.files, tiles: this.tiles, palette: this.o.palette, scale: this.o.scale, detail: this.o.detail, tileUrl: (p) => `pmtiles://${new URL(p, location.href).href}` });
  }
  private setStyle() {
    if (!this.map) return;
    this.map.setStyle(this.style(), { diff: false });
    this.map.once('style.load', () => { if (this.dead) return; this.box.dataset.tiles = this.tiles.ontario ? 'streets' : this.tiles.world ? 'world' : 'bundled'; this.addPins(); if (this.mode === 'globe') this.map.setProjection({ type: 'globe' }); });
  }
  restyle(p: Palette) { this.o = { ...this.o, palette: p }; this.setStyle(); }

  // ---------------------------------------------------------------- the pins
  private addPins() {
    if (this.map.getSource('pins')) return this.sync(true);
    const m = this.map, k = this.o.scale, c = this.o.palette, col = ['get', 'c'], is = (key: string) => ['==', ['get', key], 1];
    for (const id of ['spider', 'pins', 'clusters', 'ripples']) m.addSource(id, { type: 'geojson', data: collection([]) });
    m.addLayer({ id: 'spider', type: 'line', source: 'spider', paint: { 'line-color': c['label-2'], 'line-width': k, 'line-opacity': 0.6 } });
    m.addLayer({ id: 'pin-glow', type: 'circle', source: 'pins', paint: { 'circle-color': col, 'circle-radius': ['case', is('hot'), 17 * k, 11 * k], 'circle-blur': 1, 'circle-opacity': ['case', is('hot'), 0.55, is('past'), 0, 0.4] } });
    m.addLayer({ id: 'breath', type: 'circle', source: 'pins', filter: is('live'), paint: { 'circle-color': col, 'circle-radius': 11 * k, 'circle-opacity': 0.22 } });
    // three shapes, not only colours: a visitor is a dot, a lead a ring, an order a dot in a white ring
    m.addLayer({ id: 'pin', type: 'circle', source: 'pins', paint: {
      'circle-color': ['case', ['==', ['get', 'kind'], 'lead'], c.bubble, col], 'circle-radius': ['case', is('hot'), 7.5 * k, is('past'), 4.5 * k, 6.5 * k],
      'circle-stroke-color': ['case', ['==', ['get', 'kind'], 'lead'], col, ['==', ['get', 'kind'], 'order'], '#ffffff', c.halo], 'circle-stroke-width': ['match', ['get', 'kind'], 'lead', 3.2 * k, 'order', 2.4 * k, 1.5 * k] } });
    m.addLayer({ id: 'ripple', type: 'circle', source: 'ripples', paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-radius': 6 * k, 'circle-stroke-color': c.visitor, 'circle-stroke-width': 2 * k, 'circle-stroke-opacity': 0 } });
    m.addLayer({ id: 'cluster', type: 'circle', source: 'clusters', paint: { 'circle-color': c.bubble, 'circle-radius': ['step', ['get', 'n'], 14 * k, 10, 17 * k, 40, 21 * k], 'circle-stroke-color': col, 'circle-stroke-width': ['case', is('hot'), 4 * k, 3 * k] } });
    m.addLayer({ id: 'cluster-n', type: 'symbol', source: 'clusters', layout: { 'text-field': ['get', 'label'], 'text-font': ['noto-medium'], 'text-size': 13 * k, 'text-allow-overlap': true, 'text-ignore-placement': false }, paint: { 'text-color': c['bubble-ink'] } });
    this.setHeat(this.heat);
    this.sync(true);
  }
  setHeat(on: boolean) { this.heat = on; this.map?.getLayer('heat') && this.map.setLayoutProperty('heat', 'visibility', on ? 'visible' : 'none'); }
  setPins(pins: PinSpec[]) {
    const at = new Map(spread(pins).map((x) => [x.id, x]));
    this.pins = pins.map((p) => ({ ...p, lng: at.get(p.id)!.lng, lat: at.get(p.id)!.lat }));
    if (this.map) this.sync();
  }
  private sync(force = false) {
    const m = this.map;
    if (!m?.getSource('pins')) return;
    const zoom = m.getZoom(), k = this.o.scale, c = this.o.palette;
    if (this.spider && Math.abs(this.spider.zoom - zoom) > 0.4) this.spider = null;
    const key = JSON.stringify([Math.round(zoom * 20), this.spider?.ids, this.pins.map((p) => [p.id, p.lng, p.lat, p.kind, p.live, p.level])]);
    if (key === this.key && !force) return;
    this.key = key;
    const open = new Set(this.spider?.ids ?? []), g = groupPins(this.pins, c, zoom, k, open), at = new Map<string, [number, number]>(), web: unknown[] = [];
    if (this.spider) {
      const mid = m.project(this.spider.at), off = spiderOffsets(this.spider.ids.length, 30 * k);
      this.spider.ids.forEach((id, i) => {
        const ll = m.unproject([mid.x + off[i]![0], mid.y + off[i]![1]]);
        at.set(id, [ll.lng, ll.lat]);
        web.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [this.spider!.at, [ll.lng, ll.lat]] } });
      });
    }
    this.bubbles = new Map(g.clusters.map((x) => [x.key, x]));
    const lone = g.lone.map((p) => { const s = at.get(p.id); return s ? { ...p, lng: s[0], lat: s[1] } : p; });
    m.getSource('spider').setData(collection(web));
    m.getSource('pins').setData(collection([...lone].sort((a, b) => a.score - b.score).map((p) => point(p.lng, p.lat, { id: p.id, kind: p.kind, c: pinColour(p, c), hot: p.level === 'hot' ? 1 : 0, live: p.live ? 1 : 0, past: p.kind === 'visitor' && !p.live ? 1 : 0 }))));
    m.getSource('clusters').setData(collection(g.clusters.map((x) => point(x.lng, x.lat, { key: x.key, n: x.n, label: x.n > 999 ? '999+' : String(x.n), c: x.colour, hot: x.hot ? 1 : 0 }))));
    m.getSource('heat')?.setData(collection(this.pins.map((p) => point(p.lng, p.lat, { w: p.level === 'hot' ? 1 : 0.55 }))));
    this.box.dataset.pins = String(this.pins.length); this.box.dataset.clusters = String(g.clusters.length);
    const ids = new Set(this.pins.map((p) => p.id));
    if (this.seen) this.ripple(lone.filter((p) => !this.seen!.has(p.id) && (p.live || p.kind !== 'visitor')));
    this.seen = ids;
  }
  private ripple(pins: PinSpec[]) {
    if (!pins.length || reducedMotion()) return;
    const src = this.map.getSource('ripples'), k = this.o.scale, t0 = performance.now();
    src.setData(collection(pins.map((p) => point(p.lng, p.lat, {}))));
    const step = (t: number) => {
      if (this.dead || !this.map?.getLayer('ripple')) return;
      const f = Math.min(1, (t - t0) / 1800);
      this.map.setPaintProperty('ripple', 'circle-radius', (6 + 42 * (1 - (1 - f) ** 3)) * k);
      this.map.setPaintProperty('ripple', 'circle-stroke-opacity', 0.7 * (1 - f));
      if (f < 1) this.frames[0] = requestAnimationFrame(step);
    };
    cancelAnimationFrame(this.frames[0] ?? 0);
    this.frames[0] = requestAnimationFrame(step);
  }
  /** People on the site breathe: about 4 seconds a breath, 10 frames a second, only while someone is there and the map is on screen. */
  private breathe() {
    if (reducedMotion()) return;
    let last = 0;
    const step = (t: number) => {
      if (this.dead) return;
      if (t - last > 100 && this.awake && this.pins.some((p) => p.live) && this.map?.getLayer('breath')) {
        last = t;
        const s = (Math.sin((t / 4000) * Math.PI * 2) + 1) / 2;
        this.map.setPaintProperty('breath', 'circle-radius', (10 + 7 * s) * this.o.scale);
        this.map.setPaintProperty('breath', 'circle-opacity', 0.3 - 0.2 * s);
      }
      this.frames[1] = requestAnimationFrame(step);
    };
    this.frames[1] = requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------- pointer and camera
  private wire() {
    const m = this.map;
    const hit = (p: { x: number; y: number }, r: number) => m.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers: ['pin', 'cluster'] })
      .map((f: any) => { const q = m.project(f.geometry.coordinates); return { f, d: Math.hypot(q.x - p.x, q.y - p.y) }; }).sort((a: any, b: any) => a.d - b.d)[0]?.f;
    m.on('mousemove', (e: any) => { if (m.getLayer('pin')) m.getCanvas().style.cursor = hit(e.point, 5) ? 'pointer' : ''; });
    m.on('click', (e: any) => {
      const f = hit(e.point, REACH);
      if (!f) { if (this.spider) { this.spider = null; this.sync(true); } return this.ev.select(null, null); }
      if (f.properties.key) return this.open(String(f.properties.key));
      const id = String(f.properties.id), up = cardLift(this.box.clientWidth, this.box.clientHeight);
      if (up && f.geometry.coordinates && m.project(f.geometry.coordinates).y > this.box.clientHeight * 0.35) { this.held = true; cancelAnimationFrame(this.sway); m.easeTo({ center: f.geometry.coordinates, offset: [0, -up], duration: reducedMotion() ? 0 : 350 }); }
      this.ev.select(id, this.spot(f.geometry.coordinates));
    });
    m.on('movestart', (e: any) => { if (e?.originalEvent) { this.held = true; cancelAnimationFrame(this.sway); } });
    m.on('move', () => this.ev.moving?.());
    m.on('webglcontextlost', () => { this.away = m; this.map = null; clearTimeout(this.timers.lost); this.timers.lost = setTimeout(() => { if (!this.dead) this.ev.lost?.(); }, 4000); });
    m.on('webglcontextrestored', () => { clearTimeout(this.timers.lost); const back = () => { if (this.dead) return; this.map = m; this.away = null; this.addPins(); }; if (m.isStyleLoaded()) back(); else m.once('style.load', back); });
    m.on('zoomend', () => this.sync());
    m.on('moveend', () => this.tell());
    this.tell();
  }
  private tell() {
    if (this.dead || !this.map) return;
    this.box.dataset.zoom = this.map.getZoom().toFixed(2);
    if (this.mode === 'globe') return this.ev.moved(null);
    const b = this.map.getBounds();
    this.ev.moved([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  }
  private spot(ll: [number, number]): Spot { const p = this.map.project(ll); return { x: p.x, y: p.y, w: this.box.clientWidth, h: this.box.clientHeight }; }
  spotOf(id: string): Spot | null {
    const p = this.pins.find((x) => x.id === id);
    if (!p || !this.map || this.mode === 'globe') return null;
    const i = this.spider?.ids.indexOf(id) ?? -1;
    if (this.spider && i >= 0) { const s = this.spot(this.spider.at), o = spiderOffsets(this.spider.ids.length, 30 * this.o.scale)[i]!; return { ...s, x: s.x + o[0], y: s.y + o[1] }; }
    return this.spot([p.lng, p.lat]);
  }
  /** A bubble: zoom in to where it splits, or, when its people share one spot, open it as a ring. */
  private open(key: string) {
    const x = this.bubbles.get(key), k = this.o.scale;
    if (!x) return;
    this.held = true; cancelAnimationFrame(this.sway);
    const members = this.pins.filter((p) => x.ids.includes(p.id)).map((p) => clusterIn(p, this.o.palette));
    const z = splitZoom(members, this.map.getZoom(), MAX_ZOOM, (n) => radiusAt(n, k));
    if (z === null || members.length === 0) { this.spider = { ids: x.ids.slice(0, 40), at: [x.lng, x.lat], zoom: this.map.getZoom() }; this.sync(true); return; }
    this.spider = null;
    this.map.easeTo({ center: [x.lng, x.lat], zoom: Math.min(MAX_ZOOM, z + 0.2), duration: reducedMotion() ? 0 : 600 });
  }
  view(mode: ViewMode) {
    this.mode = mode;
    this.held = false;
    if (!this.map) return;
    cancelAnimationFrame(this.sway);
    this.map.setProjection({ type: mode === 'globe' ? 'globe' : 'mercator' });
    this.box.dataset.view = mode;
    this.frame(reducedMotion() ? 0 : 900);
  }
  private frame(ms: number) {
    const m = this.map, k = this.o.scale, w = this.box.clientWidth, h = this.box.clientHeight, home = this.o.home;
    if (!m || !w || !h) return;
    if (this.mode === 'globe') {
      const lng = (home[0] + home[2]) / 2, lat = Math.max(-35, Math.min(35, (home[1] + home[3]) / 2));
      m.easeTo({ center: [lng, lat], zoom: globeZoom(w, h, lat), duration: ms });
      if (!reducedMotion()) this.turn(lng, lat, ms);
      return;
    }
    // the world: home and everyone, never cut off by the map's edge
    const all = this.mode === 'world' ? this.pins.reduce<Bounds>((b, p) => [Math.min(b[0], p.lng), Math.min(b[1], p.lat), Math.max(b[2], p.lng), Math.max(b[3], p.lat)], [...home]) : home;
    const pad = Math.min(this.mode === 'world' ? 48 * k : 16 * k, w / 6, h / 6);
    m.fitBounds([[all[0], all[1]], [all[2], all[3]]], { padding: { top: pad, bottom: pad, left: pad, right: pad }, maxZoom: this.mode === 'world' ? DETAIL_ZOOM + 2 : FRAME_MAX_ZOOM, duration: ms });
  }
  /** The globe turns slowly to and fro until someone touches it. */
  private turn(lng: number, lat: number, wait: number) {
    const t0 = performance.now() + wait + 200;
    let last = 0;
    const step = (t: number) => {
      if (this.dead || this.mode !== 'globe' || this.held) return;
      if (this.map && this.awake && t > t0 && t - last > 33) { last = t; this.map.jumpTo({ center: [lng + 35 * Math.sin((t - t0) / 9000), lat] }); }
      this.sway = requestAnimationFrame(step);
    };
    this.sway = requestAnimationFrame(step);
  }
  zoomBy(n: number) { this.held = true; cancelAnimationFrame(this.sway); this.map?.easeTo({ zoom: this.map.getZoom() + n, duration: reducedMotion() ? 0 : 300 }); }
  flyTo(lng: number, lat: number) { this.held = true; cancelAnimationFrame(this.sway); this.map?.easeTo({ center: [lng, lat], zoom: Math.max(this.map.getZoom(), inside(lng, lat) ? 9.5 : 5), duration: reducedMotion() ? 0 : 700 }); }
  focus(id: string) {
    const p = this.pins.find((x) => x.id === id);
    if (!p || !this.map) return;
    this.held = true; cancelAnimationFrame(this.sway);
    this.map.once('moveend', () => this.ev.select(id, this.spot([p.lng, p.lat])));
    this.map.easeTo({ center: [p.lng, p.lat], zoom: Math.max(this.map.getZoom(), inside(p.lng, p.lat) ? 11 : 6), offset: [0, -cardLift(this.box.clientWidth, this.box.clientHeight)], duration: reducedMotion() ? 0 : 700 });
  }
}
const inside = (lng: number, lat: number) => lng > STREETS[0] && lng < STREETS[2] && lat > STREETS[1] && lat < STREETS[3];
