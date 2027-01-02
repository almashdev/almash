'use client';
// The Live map for staff screens: who is on the site now, today and in the last 7 days, and the leads and orders, on a street
// map or a globe, with a list beside it that says the same in words. The brand gives the route, the area it frames first, its
// words and (in CSS) its colours. The map engine loads only when this is on a page. Wiring: README.md.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AGE_NOTE_MS, ASSETS, ATTRIBUTION, SOUTHERN_ONTARIO, STREETS, filesAt, inBounds, overlaps, type Bounds } from './config.ts';
import { LAYERS, ago, busiest, kindWords, inLayer, pageOf, placeOf, rowWords, sortPins, sourceWords, spent, weight, type Layer, type LivePin } from './model.ts';
import { readPalette } from './palette.ts';
import type { MapView, Spot, ViewMode } from './engine.ts';
import { useLiveMap } from './use-live-map.ts';
import { useDark, type Theme } from './theme.ts';

export interface LiveMapWords { title: string; /** the home view's button */ area: string; lead: string; order: string; /** the leads layer */ leads: string; empty: string }
const WORDS: LiveMapWords = { title: 'Live map', area: 'Area', lead: 'Lead', order: 'Order', leads: 'Leads and orders', empty: 'No one is on the site right now. New visitors show here within a minute.' };
export interface LiveMapProps {
  /** the brand's signed-in route (server.ts createLiveMapRoute) */
  endpoint: string;
  /** the same answer read by the page, so the first paint has data */
  initial?: unknown;
  /** what the map frames first: SOUTHERN_ONTARIO, CANADA, WORLD or your own box */
  home?: Bounds;
  /** the country that is not named after a city */
  homeCountry?: string;
  words?: Partial<LiveMapWords>;
  theme?: Theme;
  /** where the site serves the map's files */
  assets?: string;
  /** the layers on at first */
  layers?: Layer[];
  /** a TV: opens as a wall screen */
  wall?: boolean;
  /** the clock, for tests */
  now?: () => number;
}
const LIST = 60;
/** Where a floating card stands beside its pin, inside the map. */
const floatAt = (at: Spot) => ({ left: Math.max(12, Math.min(at.x + 330 > at.w ? at.x - 316 : at.x + 20, at.w - 308)), top: Math.max(12, Math.min(at.y - 60, at.h - 290)) });

export function LiveMap({ endpoint, initial, home = SOUTHERN_ONTARIO, homeCountry = 'CA', words, theme = 'auto', assets = ASSETS, layers, wall: startWall = false, now = Date.now }: LiveMapProps) {
  const w = { ...WORDS, ...words };
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), view = useRef<MapView | null>(null), card = useRef<HTMLDivElement>(null);
  const { data, refused, failed } = useLiveMap(endpoint, initial);
  const [on, setOn] = useState<Layer[]>(layers ?? LAYERS.map((l) => l.layer));
  const [heat, setHeat] = useState(false);
  const [mode, setMode] = useState<ViewMode>('home');
  const [seen, setSeen] = useState<Bounds | null>(null);
  const [picked, pick] = useState<{ id: string; at: Spot | null } | null>(null);
  const [tab, setTab] = useState<'people' | 'places'>('people');
  const [engine, setEngine] = useState<'loading' | 'ready' | 'none'>('loading');
  const [wall, setWall] = useState(startWall);
  const [clock, tick] = useState(() => (data ? Date.parse(data.at) : 0));
  const pageDark = useDark(root, theme), dark = wall || pageDark;
  const worldly = home[2] - home[0] > 200, homeKey = home.join(',');
  const pins = useMemo(() => sortPins(data?.pins ?? []), [data]);
  const shown = useMemo(() => pins.filter((p) => on.some((l) => inLayer(p, l))), [pins, on]);
  const placed = useMemo(() => shown.filter((p) => p.lat !== null && p.lng !== null), [shown]);
  /** the browser took the map's graphics away: the plain canvas draws from then on */
  const [flat, setFlat] = useState(false);
  const latest = useRef({ placed, heat, mode, dark }); latest.current = { placed, heat, mode, dark };

  useEffect(() => { tick(now()); const t = setInterval(() => tick(now()), 10_000); return () => clearInterval(t); }, [data, now]);

  const give = useCallback((m: MapView, list: LivePin[]) => m.setPins(list.map((p) => ({ id: p.id, lng: p.lng!, lat: p.lat!, kind: p.kind, live: p.live, level: p.level, colour: p.colour ?? null, score: weight(p) }))), []);
  /** an open card goes along with its pin: straight to its style while the map moves, in the state when it rests */
  const open = useRef<string | null>(null); open.current = picked?.at ? picked.id : null;
  const follow = useCallback((rest: boolean) => {
    const id = open.current, at = id ? view.current?.spotOf(id) : null;
    if (!id || !at) return;
    if (rest) { pick((o) => (o?.id === id ? { id, at } : o)); return; }
    const f = at.w >= 640 ? floatAt(at) : null, el = card.current;
    if (f && el) { el.style.left = `${f.left}px`; el.style.top = `${f.top}px`; }
  }, []);
  /** the theme the map was last drawn in */
  const painted = useRef(dark);
  // ---- the engine: WebGL, or a plain canvas when it is missing or fails to start
  useEffect(() => {
    const box = stage.current;
    if (!box || !root.current) return;
    let gone = false, mine: MapView | null = null;
    setEngine('loading');
    void (async () => {
      const [gl, plain] = [await import('./engine.ts'), () => import('./canvas.ts')];
      if (gone) return;
      const bounds = homeKey.split(',').map(Number) as Bounds, size = wall ? Math.max(1, Math.min(2, Math.min(box.clientWidth / 1100, box.clientHeight / 640))) : 1;
      // on a phone the full screen is held in a hand: it moves, with one finger
      const full = wall && !startWall && matchMedia('(pointer: coarse)').matches;
      const o = { files: filesAt(assets), home: bounds, detail: !worldly && overlaps(bounds, STREETS), palette: readPalette(root.current!, latest.current.dark), scale: full ? 1 : size, wall: wall && !full, full };
      painted.current = latest.current.dark;
      const ev = { select: (id: string | null, at: Spot | null) => pick(id ? { id, at } : null), moved: (b: Bounds | null) => { setSeen(b); follow(true); }, moving: () => follow(false), lost: () => { if (!gone) setFlat(true); } };
      const open = async (m: MapView) => { mine = m; if (await m.start()) return true; m.destroy(); mine = null; box.replaceChildren(); box.className = 'lm-stage'; return false; };
      const ok = (!flat && gl.hasWebGL() && (await open(new gl.MapEngine(box, ev, o)))) || (!gone && (await open(new (await plain()).CanvasMap(box, ev, o))));
      if (gone) { (mine as MapView | null)?.destroy(); return; }
      setEngine(ok ? 'ready' : 'none');
      const m = mine as MapView | null;
      if (!m) return;
      view.current = m;
      const { placed: p, heat: h, mode: v } = latest.current;
      give(m, p); m.setHeat(h);
      if (v !== 'home') m.view(v);
    })();
    return () => { gone = true; view.current = null; mine?.destroy(); box.replaceChildren(); };
    // the palette alone is swapped below without starting again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, homeKey, worldly, wall, flat, give]);
  useEffect(() => { if (view.current && root.current && painted.current !== dark) { painted.current = dark; view.current.restyle(readPalette(root.current, dark)); } }, [dark, engine]);
  useEffect(() => { if (view.current) give(view.current, placed); }, [placed, give, engine]);
  useEffect(() => { view.current?.setHeat(heat); }, [heat, engine]);

  // ---- a wall screen: the browser's full screen, or the whole window where that is not allowed
  const enter = () => { setWall(true); pick(null); void root.current?.requestFullscreen?.().catch(() => undefined); };
  const leave = useCallback(() => { setWall(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); }, []);
  useEffect(() => {
    if (!wall) return;
    const change = () => { if (!document.fullscreenElement) setWall(false); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') leave(); };
    document.addEventListener('fullscreenchange', change); document.addEventListener('keydown', key);
    const over = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('fullscreenchange', change); document.removeEventListener('keydown', key); document.body.style.overflow = over; };
  }, [wall, leave]);

  const go = (m: ViewMode) => { setMode(m); pick(null); view.current?.view(m); };
  const opener = useRef<HTMLElement | null>(null);
  const choose = (p: LivePin, from: HTMLElement) => { opener.current = from; if (p.lat !== null && view.current) { if (mode === 'globe') pick({ id: p.id, at: null }); view.current.focus(p.id); } else pick({ id: p.id, at: null }); };
  const close = () => { pick(null); opener.current?.focus(); opener.current = null; };
  // an open card is still read when its person leaves
  const was = useRef<LivePin | null>(null), found = picked ? pins.find((p) => p.id === picked.id) ?? null : null;
  if (!picked) was.current = null; else if (found) was.current = found;
  const one = found ?? (picked && was.current?.id === picked.id ? { ...was.current, live: false } : null);
  useEffect(() => { if (one && opener.current) card.current?.focus(); /* only when it opens */ }, [one?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const out = seen && mode !== 'globe' ? placed.filter((p) => ![0, 360, -360].some((d) => inBounds(p.lng! + d, p.lat!, seen))) : [];
  const age = data ? clock - Date.parse(data.at) : 0, late = !!data && (data.stale || failed || age > AGE_NOTE_MS);
  const week = data?.days.reduce((a, d) => a + d.n, 0) ?? 0;
  const places = useMemo(() => busiest(placed, 12), [placed]);
  const rows = wall ? shown.filter((p) => p.live || p.kind !== 'visitor').slice(0, 9) : shown.slice(0, LIST);
  const label = (l: Layer) => (l === 'leads' ? w.leads : LAYERS.find((x) => x.layer === l)!.label);
  const total = (l: Layer) => pins.filter((p) => inLayer(p, l)).length;
  const box = stage.current;
  const floats = picked?.at && box && box.clientWidth >= 640 ? floatAt(picked.at) : null;

  return (
    <section ref={root} className="lm" data-theme={dark ? 'dark' : 'light'} data-wall={wall || undefined} data-engine={engine} aria-label={w.title}>
      <header className="lm-head">
        <h2 className="lm-title">{w.title}</h2>
        <dl className="lm-numbers">
          <div data-live><dt>On the site now</dt><dd>{data ? data.live_now : '...'}</dd></div>
          <div><dt>Today</dt><dd>{data ? data.today : '...'}</dd></div>
          <div><dt>Last 7 days</dt><dd>{data ? week : '...'}</dd></div>
        </dl>
        <button type="button" className="lm-btn lm-full" onClick={wall ? leave : enter}>{wall ? 'Close full screen' : 'Full screen'}</button>
      </header>
      <p className="lm-sr" role="status">{data ? `${data.live_now} on the site now` : ''}</p>
      {data && (late || refused) ? <p className="lm-note" data-late role={refused ? 'alert' : undefined}>{refused ? `${refused} ` : failed ? 'The connection is away. Trying again. ' : data.stale ? 'New data is not coming in. ' : ''}Shown as of {ago(data.at, clock)}.</p> : null}

      <div className="lm-bar">
        <div className="lm-chips" role="group" aria-label="What the map shows">
          {LAYERS.map(({ layer }) => <button key={layer} type="button" className="lm-chip" data-layer={layer} aria-pressed={on.includes(layer)} onClick={() => { pick(null); setOn((o) => (o.includes(layer) ? o.filter((x) => x !== layer) : [...o, layer])); }}>
            <i aria-hidden="true" />{label(layer)} {data ? <b>{total(layer)}</b> : null}</button>)}
          <button type="button" className="lm-chip" data-layer="heat" aria-pressed={heat} onClick={() => setHeat((h) => !h)}><i aria-hidden="true" />Hot spots</button>
        </div>
      </div>

      <div className="lm-body">
        <div className="lm-map">
          <div ref={stage} className="lm-stage" />
          {engine === 'none' ? <p className="lm-over">The map cannot be drawn in this browser. The list has everything it shows.</p>
            : refused && !data ? <p className="lm-over" role="alert">{refused}</p>
            : !data ? <p className="lm-over" role="status">{failed ? 'The visitors could not be loaded. Trying again.' : 'Loading the map'}</p>
            : on.length === 0 ? <p className="lm-over">Turn on a layer to see people on the map.</p>
            : shown.length === 0 ? <p className="lm-over">{w.empty}</p> : null}
          <div className="lm-views" role="group" aria-label="Map view">
            {(worldly ? [['home', 'Map'], ['globe', 'Globe']] as const : [['home', w.area], ['world', 'World'], ['globe', 'Globe']] as const).map(([m, name]) =>
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => go(m)}>{name}</button>)}
          </div>
          <div className="lm-zoom">
            <button type="button" aria-label="Zoom in" onClick={() => view.current?.zoomBy(1)}>+</button>
            <button type="button" aria-label="Zoom out" onClick={() => view.current?.zoomBy(-1)}>&minus;</button>
          </div>
          {out.length ? <button type="button" className="lm-out" onClick={() => go(worldly ? 'home' : 'world')}>{out.length} outside this view <b>Show {out.length === 1 ? 'it' : 'all'}</b></button> : null}
          <p className="lm-credit"><a href={ATTRIBUTION.href} target="_blank" rel="noreferrer" title={ATTRIBUTION.detail}>&copy; {ATTRIBUTION.text}</a></p>
          {one ? <div ref={card} className="lm-card" role="dialog" aria-label={kindWords(one, w)} tabIndex={-1} style={floats ?? undefined} data-floats={floats ? '' : undefined} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
            <button type="button" className="lm-x" aria-label="Close" onClick={close}>&times;</button>
            <p className="lm-kind"><Dot p={one} />{kindWords(one, w)}{one.brand ? ` on ${one.brand}` : ''}</p>
            <p className="lm-place">{placeOf(one, homeCountry)}</p>
            <dl>
              {one.title ? <div><dt>About</dt><dd>{one.title}</dd></div> : null}
              {one.path ? <div><dt>Page</dt><dd>{pageOf({ title: null, path: one.path })}</dd></div> : null}
              {one.source ? <div><dt>Came from</dt><dd>{sourceWords(one.source)}</dd></div> : null}
              {spent(one.seconds) ? <div><dt>Time on the site</dt><dd>{spent(one.seconds)}</dd></div> : null}
              {one.device ? <div><dt>Device</dt><dd>{one.device[0]!.toUpperCase() + one.device.slice(1)}</dd></div> : null}
              {!one.live && one.at ? <div><dt>{one.kind === 'visitor' ? 'Last seen' : 'Came in'}</dt><dd>{ago(one.at, clock)}</dd></div> : null}
            </dl>
            {one.href ? <a className="lm-btn lm-go" href={one.href}>Open {one.kind === 'order' ? w.order.toLowerCase() : one.kind === 'lead' ? w.lead.toLowerCase() : 'visit'}</a> : null}
          </div> : null}
        </div>

        <div className="lm-side">
          {wall ? null : <div className="lm-tabs" role="group" aria-label="The list">
            <button type="button" aria-pressed={tab === 'people'} onClick={() => setTab('people')}>People</button>
            <button type="button" aria-pressed={tab === 'places'} onClick={() => setTab('places')}>Places</button>
          </div>}
          {tab === 'people' || wall ? <ul className="lm-list" aria-label="People">
            {rows.map((p) => <li key={p.id}><button type="button" aria-current={one?.id === p.id || undefined} onClick={(e) => choose(p, e.currentTarget)}>
              <Dot p={p} /><span className="lm-row"><b>{placeOf(p, homeCountry)}</b><small>{[p.brand, ...rowWords(p, w)].filter(Boolean).join(' · ')}</small></span>
              <time>{p.live ? spent(p.seconds) ?? 'now' : ago(p.at, clock)}</time></button></li>)}
            {!rows.length && data ? <li className="lm-none">No one to list yet.</li> : null}
            {!wall && shown.length > LIST ? <li className="lm-none">The {LIST} newest of {shown.length}.</li> : null}
          </ul> : <ul className="lm-list" aria-label="Places">
            {places.map((q) => <li key={q.key}><button type="button" onClick={() => { pick(null); view.current?.flyTo(q.lng, q.lat); }}>
              <span className="lm-row"><b>{q.name}</b><small>{q.live ? `${q.live} now` : 'None now'}</small></span><time>{q.n}</time></button></li>)}
            {!places.length && data ? <li className="lm-none">No places yet.</li> : null}
          </ul>}
          {data?.unplaced ? <p className="lm-foot">{data.unplaced} without a known place{on.length ? ', in the list only' : ''}.</p> : null}
        </div>
      </div>
    </section>
  );
}
/** The pin's own shape beside its words: a dot, a ring for a lead, a dot in a ring for an order. */
function Dot({ p }: { p: LivePin }) {
  const tone = p.kind === 'order' ? 'order' : p.kind === 'lead' ? p.level ?? 'cool' : p.live ? 'visitor' : 'past';
  return <i className="lm-dot" data-kind={p.kind} data-live={p.live || undefined} style={{ ['--c' as never]: p.colour ?? `var(--lm-${tone})` }} aria-hidden="true" />;
}
