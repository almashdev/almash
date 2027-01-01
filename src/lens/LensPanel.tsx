'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CHANNEL_LABEL, DEVICE_WORDS, agoWords, heatRadius, pageName, stateAt, type LensDevice, type LensGroup, type LensPos } from './model.ts';

// Lens for staff: what people do on the public pages. Overview (where people get stuck, where visits came from with AI
// answer engines named), Recordings (replays), Heat maps (clicks, rage, dead, how far they read), Live (watch a live
// visitor's page, REQ-1097 in the source) and, for Admins, Settings. The brand mounts <LensPanel /> on its Admin Lens page
// and on the Sales visitors page, with its /api/staff/lens route (lens/server.ts createLensStaff). Styles: lens.css.
// Nothing here holds anything a visitor typed: copies are masked in the browser and cleaned again on the server.

interface Totals { views: number; sessions: number; rage: number; dead: number; avg_depth: number; recorded: number }
interface PageRow { path: string; device: LensDevice; views: number; rage: number; dead: number; avg_depth?: number; clicks?: number; has_copy: boolean }
interface Channel { channel: string; group: LensGroup; sessions: number }
interface Overview { days: number; totals: Totals; pages: PageRow[]; channels: Channel[]; sessions: number }
interface RecRow { view: number; session: string; at: string; path: string; device: LensDevice; seconds: number; depth: number; rage: number; dead: number; channel: string }
interface Recording { view: number; path: string; device: LensDevice; vw: number; vh: number; doc_h: number; at: string; track: number[][];
  others: Array<{ view: number; at: string; path: string; rage: number; dead: number }> }
interface Copy { found?: boolean; html?: string | null; vw?: number; vh?: number; doc_h?: number }
interface Heat { path: string; device: LensDevice; views: number; clicks: number; rage: number; dead: number; doc_h: number | null;
  cells: Array<{ x: number; y: number; n: number; r: number; d: number }>; depth: number[]; targets: Array<{ sel: string; n: number; r: number; d: number }> }
interface Frame { watching: boolean; waiting?: boolean; seq?: number; stale?: boolean; html?: string | null; pos?: LensPos }
interface LiveRow { session: string; path: string | null; channel: string; signed_in: boolean; started_at: string; last_seen: string; views: number; watching: boolean }
interface Settings { enabled: boolean; sample_percent: number; keep_days: number; live_enabled: boolean; copy_hour_mb: number; copy_total_mb: number }

type Q = Record<string, string | number | undefined>;
function api(endpoint: string) {
  return {
    async read<T>(what: string, p: Q = {}): Promise<T> {
      const q = new URLSearchParams({ what });
      for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== '') q.set(k, String(v));
      const r = await fetch(`${endpoint}?${q}`, { cache: 'no-store', credentials: 'same-origin' });
      const j = (await r.json()) as T & { error?: string };
      if (!r.ok) throw new Error(j.error ?? 'Could not load.');
      return j;
    },
    async act<T = { ok: boolean }>(action: string, p: Record<string, unknown> = {}): Promise<T> {
      const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...p }), credentials: 'same-origin' });
      const j = (await r.json()) as T & { error?: string };
      if (!r.ok) throw new Error(j.error ?? 'That did not work.');
      return j;
    }
  };
}
type Api = ReturnType<typeof api>;
const errText = (e: unknown) => (e instanceof Error ? e.message : 'Could not load.');
const label = (ch: string) => CHANNEL_LABEL[ch] ?? ch;

function useRead<T>(a: Api, what: string, p: Q, every = 0) {
  const key = what + JSON.stringify(p);
  const [st, setSt] = useState<{ k: string; d: T | null; err: string }>({ k: '', d: null, err: '' });
  useEffect(() => {
    let live = true;
    const load = () => a.read<T>(what, JSON.parse(key.slice(what.length)) as Q)
      .then((x) => { if (live) setSt({ k: key, d: x, err: '' }); })
      .catch((e: unknown) => { if (live) setSt({ k: key, d: null, err: errText(e) }); });
    void load();
    const t = every ? setInterval(() => { if (document.visibilityState === 'visible') void load(); }, every) : undefined;
    return () => { live = false; if (t) clearInterval(t); };
  }, [a, what, key, every]);
  const cur = st.k === key ? st : null;
  return { d: cur?.d ?? null, err: cur?.err ?? '' };
}
const Wait = () => <p className="lens-empty" role="status">Loading.</p>;
const Err = ({ m }: { m: string }) => <p className="lens-error" role="alert">{m}</p>;

// ------------------------------------------------------------------ the picture of a page
const STILL = '<style>*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}html{scroll-behavior:auto!important}</style>';
const withStill = (html: string) => (html.includes('</head>') ? html.replace('</head>', `${STILL}</head>`) : STILL + html);
interface ViewerApi { win: Window | null; doc: Document | null }
/** A masked copy drawn as a picture: a sandboxed frame without scripts, scaled to the width available. */
export function LensViewer({ html, vw, height, onReady, children, title }: { html: string; vw: number; height: number; onReady?: (a: ViewerApi) => void; children?: ReactNode; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / vw));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [vw]);
  useEffect(() => {
    const f = frame.current;
    if (!f) return;
    const ready = () => onReady?.({ win: f.contentWindow, doc: f.contentDocument });
    f.addEventListener('load', ready);
    // a small copy may have loaded before this listener was added; the copy's own address tells it from the empty page a frame starts as
    if (f.contentDocument?.readyState === 'complete' && f.contentWindow?.location.href === 'about:srcdoc') ready();
    return () => f.removeEventListener('load', ready);
  }, [html, onReady]);
  return (
    <div className="lens-view" ref={box} style={{ height: Math.round(height * scale) }} data-testid="lens-viewer">
      <div className="lens-view__stage" style={{ width: vw, height, transform: `scale(${scale})` }}>
        <iframe ref={frame} title={title} sandbox="allow-same-origin" srcDoc={withStill(html)} width={vw} height={height} className="lens-view__frame" tabIndex={-1} />
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the panel
type Tab = 'overview' | 'recordings' | 'heat' | 'live' | 'settings';
export function LensPanel({ endpoint = '/api/staff/lens', admin = false }: { endpoint?: string; admin?: boolean }) {
  const a = useMemo(() => api(endpoint), [endpoint]);
  const [tab, setTab] = useState<Tab>('overview');
  const [days, setDays] = useState(7);
  const [focus, setFocus] = useState<{ path: string; device: LensDevice } | null>(null);
  const tabs: Array<[Tab, string]> = [['overview', 'Overview'], ['recordings', 'Recordings'], ['heat', 'Heat maps'], ['live', 'Live'], ...(admin ? [['settings', 'Settings'] as [Tab, string]] : [])];
  return (
    <div className="lens" data-testid="lens">
      <div className="lens-top">
        <div className="lens-seg" role="tablist" aria-label="Lens">
          {tabs.map(([k, l]) => <button type="button" role="tab" key={k} className={`lens-seg__b${tab === k ? ' is-on' : ''}`} aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`lens-tab-${k}`}>{l}</button>)}
        </div>
        {tab !== 'live' && tab !== 'settings' && (
          <label className="lens-field"><span>Last</span>
            <select className="lens-select" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 30, 90].map((d) => <option key={d} value={d}>{d} days</option>)}</select></label>)}
      </div>
      {tab === 'overview' && <OverviewTab a={a} days={days} onHeat={(p) => { setFocus(p); setTab('heat'); }} onRecs={() => setTab('recordings')} />}
      {tab === 'recordings' && <RecordingsTab a={a} days={days} />}
      {tab === 'heat' && <HeatTab a={a} days={days} focus={focus} />}
      {tab === 'live' && <LiveTab a={a} />}
      {tab === 'settings' && admin && <SettingsTab a={a} />}
    </div>
  );
}

function OverviewTab({ a, days, onHeat, onRecs }: { a: Api; days: number; onHeat: (p: { path: string; device: LensDevice }) => void; onRecs: () => void }) {
  const { d, err } = useRead<Overview>(a, 'lens_overview', { days });
  if (err) return <Err m={err} />;
  if (!d) return <Wait />;
  const t = d.totals;
  const ai = d.channels.filter((c) => c.group === 'ai').reduce((s, c) => s + c.sessions, 0);
  const top = Math.max(1, ...d.channels.map((c) => c.sessions));
  return (
    <div className="lens-grid">
      <div className="lens-tiles" data-testid="lens-tiles">
        <div className="lens-tile"><span>Page views</span><b>{t.views}</b><small>{t.sessions} {t.sessions === 1 ? "visit" : "visits"}</small></div>
        <div className="lens-tile"><span>Rage clicks</span><b>{t.rage}</b></div>
        <div className="lens-tile"><span>Dead clicks</span><b>{t.dead}</b></div>
        <div className="lens-tile"><span>Read on average</span><b>{t.avg_depth}%</b><small>of the page</small></div>
      </div>
      <section className="lens-card" aria-labelledby="lens-trouble">
        <h2 id="lens-trouble">Where people get stuck</h2>
        {d.pages.length ? (
          <ul className="lens-rows" data-testid="lens-trouble">
            {d.pages.map((p) => (
              <li key={`${p.path}|${p.device}`} className="lens-row">
                <span className="lens-row__name">{pageName(p)}</span>
                <span className="lens-chip lens-chip--r">{p.rage} rage</span><span className="lens-chip lens-chip--d">{p.dead} dead</span>
                <button type="button" className="lens-btn" onClick={() => onHeat({ path: p.path, device: p.device })}>Heat map</button>
              </li>))}
          </ul>) : <p className="lens-empty">No rage or dead clicks in this period.</p>}
        <button type="button" className="lens-btn" onClick={onRecs}>Watch recordings</button>
      </section>
      <section className="lens-card" aria-labelledby="lens-chan">
        <h2 id="lens-chan">Where visits came from</h2>
        {ai > 0 && <p className="lens-ai" data-testid="lens-ai"><b>{ai}</b> from AI answer engines ({Math.round((ai / Math.max(d.sessions, 1)) * 100)}%)</p>}
        {d.channels.length ? (
          <ul className="lens-bars" data-testid="lens-channels">
            {d.channels.map((c) => (
              <li key={c.channel}><span className="lens-bars__k">{label(c.channel)}</span>
                <span className="lens-bars__t"><span className={`lens-bars__b lens-bars__b--${c.group}`} style={{ width: `${Math.max(3, (c.sessions / top) * 100)}%` }} /></span>
                <b>{c.sessions}</b></li>))}
          </ul>) : <p className="lens-empty">No visits kept yet.</p>}
      </section>
    </div>
  );
}

function RecordingsTab({ a, days }: { a: Api; days: number }) {
  const [kind, setKind] = useState<'all' | 'any' | 'rage' | 'dead'>('any');
  const { d, err } = useRead<{ rows: RecRow[] }>(a, 'lens_recordings', { days, kind });
  const [open, setOpen] = useState<number | null>(null);
  const pick = useCallback((v: number) => setOpen(v), []);
  return (
    <div className="lens-grid" data-testid="lens-recordings">
      <div className="lens-seg" role="group" aria-label="Show">
        {([['any', 'Trouble'], ['rage', 'Rage'], ['dead', 'Dead'], ['all', 'All']] as const).map(([k, l]) => <button type="button" key={k} className={`lens-seg__b${kind === k ? ' is-on' : ''}`} aria-pressed={kind === k} onClick={() => { setKind(k); setOpen(null); }}>{l}</button>)}
      </div>
      {err ? <Err m={err} /> : !d ? <Wait /> : (
        <div className={`lens-split${open ? ' is-open' : ''}`}>
          <ul className="lens-rows">
            {d.rows.length === 0 && <li className="lens-empty">No recordings in this period.</li>}
            {d.rows.map((r) => (
              <li key={r.view}>
                <button type="button" className={`lens-row lens-row--btn${open === r.view ? ' is-on' : ''}`} onClick={() => setOpen(r.view)} data-testid="lens-rec">
                  <span className="lens-row__name">{pageName(r)}</span>
                  <span className="lens-muted">{label(r.channel)} · {agoWords(r.at)} · {r.seconds}s · read {r.depth}%</span>
                  {r.rage > 0 && <span className="lens-chip lens-chip--r">{r.rage} rage</span>}{r.dead > 0 && <span className="lens-chip lens-chip--d">{r.dead} dead</span>}
                </button>
              </li>))}
          </ul>
          {open && <div className="lens-grid"><Player key={open} a={a} view={open} onOpen={pick} /><button type="button" className="lens-btn" onClick={() => setOpen(null)}>Close</button></div>}
        </div>)}
    </div>
  );
}

const SPEEDS = [1, 2, 4];
function Player({ a, view, onOpen }: { a: Api; view: number; onOpen: (view: number) => void }) {
  const [st, setSt] = useState<{ rec: Recording | null; copy: Copy | null; err: string }>({ rec: null, copy: null, err: '' });
  const { rec, copy, err } = st;
  const [t, setT] = useState(0);
  const [playOn, setPlay] = useState(true);
  const [speed, setSpeed] = useState(1);
  const win = useRef<ViewerApi | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([a.read<Recording>('lens_recording', { view }), a.read<Copy>('lens_snapshot', { view })])
      .then(([r, c]) => { if (live) setSt({ rec: r, copy: c, err: '' }); }).catch((e: unknown) => { if (live) setSt({ rec: null, copy: null, err: errText(e) }); });
    return () => { live = false; };
  }, [a, view]);
  const end = useMemo(() => (rec?.track.length ? rec.track[rec.track.length - 1]![0]! + 1500 : 3000), [rec]);
  const play = playOn && t < end;
  useEffect(() => {
    if (!play || !rec) return;
    let last = performance.now(), raf = 0;
    const tick = (now: number) => { const dt = (now - last) * speed; last = now; setT((x) => Math.min(end, x + dt)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [play, rec, speed, end]);
  const s = useMemo(() => (rec ? stateAt(rec.track, t) : { cx: 0, cy: 0, sy: 0 }), [rec, t]);
  useEffect(() => { win.current?.win?.scrollTo(0, s.sy); }, [s.sy]);
  const ready = useCallback((v: ViewerApi) => { win.current = v; v.win?.scrollTo(0, s.sy); }, [s.sy]);
  if (err) return <Err m={err} />;
  if (!rec || !copy) return <Wait />;
  if (!copy.html) return <p className="lens-empty">This copy is no longer kept.</p>;
  const clicks = rec.track.filter((e) => e[1] === 2 && e[0]! <= t && t - e[0]! < 700);
  return (
    <div className="lens-grid" data-testid="lens-player">
      <LensViewer html={copy.html} vw={rec.vw} height={rec.vh} onReady={ready} title={`Replay of ${rec.path}`}>
        <span className="lens-cursor" style={{ transform: `translate(${s.cx}px, ${s.cy}px)` }} aria-hidden />
        {clicks.map((c) => <span key={c[0]} className="lens-ripple" style={{ left: c[2], top: c[3] }} aria-hidden />)}
      </LensViewer>
      <div className="lens-bar">
        <button type="button" className="lens-btn lens-btn--main" onClick={() => { if (t >= end) { setT(0); setPlay(true); } else setPlay((p) => !p); }} data-testid="lens-play">{play ? 'Pause' : t >= end ? 'Replay' : 'Play'}</button>
        <input type="range" min={0} max={end} value={Math.min(t, end)} onChange={(e) => { setT(Number(e.target.value)); setPlay(false); }} aria-label="Position" className="lens-range" />
        <button type="button" className="lens-btn" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)} aria-label="Speed">{speed}x</button>
      </div>
      {rec.others.length > 1 && (
        <p className="lens-steps">{rec.others.map((o) => <button type="button" key={o.view} className={`lens-step${o.view === view ? ' is-on' : ''}`} onClick={() => onOpen(o.view)}>{o.path}{o.rage + o.dead ? ' !' : ''}</button>)}</p>)}
    </div>
  );
}

type Layer = 'clicks' | 'rage' | 'dead' | 'scroll';
const LAYERS: Array<[Layer, string]> = [['clicks', 'Clicks'], ['rage', 'Rage clicks'], ['dead', 'Dead clicks'], ['scroll', 'How far they read']];
function drawHeat(doc: Document, h: Heat, vw: number, height: number, layer: Layer) {
  doc.getElementById('lens-heat')?.remove();
  const c = doc.createElement('canvas');
  c.id = 'lens-heat'; c.width = vw; c.height = height;
  c.setAttribute('style', `position:absolute;left:0;top:0;width:${vw}px;height:${height}px;pointer-events:none;z-index:2147483647`);
  doc.documentElement.appendChild(c);
  const g = c.getContext('2d');
  if (!g) return;
  if (layer === 'scroll') {
    h.depth.forEach((pct, i) => {
      const y0 = (i / 10) * height, y1 = ((i + 1) / 10) * height;
      g.fillStyle = `rgba(185,28,28,${(0.12 + (1 - pct / 100) * 0.55).toFixed(2)})`;
      g.fillRect(0, y0, vw, y1 - y0);
      g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif';
      g.fillText(`${pct}% reach ${(i + 1) * 10}%`, 12, y0 + 26);
    });
    return;
  }
  const val = (x: Heat['cells'][number]) => (layer === 'clicks' ? x.n : layer === 'rage' ? x.r : x.d);
  const cells = h.cells.filter((x) => val(x) > 0);
  const max = Math.max(1, ...cells.map(val));
  const rad = heatRadius(vw);
  const rgb = layer === 'clicks' ? '220,38,38' : layer === 'rage' ? '0,0,0' : '37,99,235';
  for (const x of cells) {
    const px = (x.x / 1000) * vw, al = 0.18 + 0.62 * (val(x) / max);
    const gr = g.createRadialGradient(px, x.y, 0, px, x.y, rad);
    gr.addColorStop(0, `rgba(${rgb},${al.toFixed(2)})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(px - rad, x.y - rad, rad * 2, rad * 2);
  }
}

function HeatTab({ a, days, focus }: { a: Api; days: number; focus: { path: string; device: LensDevice } | null }) {
  const list = useRead<{ pages: PageRow[] }>(a, 'lens_pages', { days });
  const pages = list.d?.pages ?? [];
  const first = pages.find((p) => p.path === focus?.path && p.device === focus?.device) ?? pages.find((p) => p.has_copy) ?? pages[0];
  const [chosen, setKey] = useState('');
  const key = chosen || (first ? `${first.path}|${first.device}` : '');
  const [layer, setLayer] = useState<Layer>('clicks');
  const [path, device] = key.split('|') as [string, LensDevice];
  const [st, setSt] = useState<{ k: string; heat: Heat | null; copy: Copy | null; err: string }>({ k: '', heat: null, copy: null, err: '' });
  const win = useRef<ViewerApi | null>(null);
  const k = `${path}|${device}|${days}`;
  useEffect(() => {
    if (!path) return;
    let live = true;
    Promise.all([a.read<Heat>('lens_heatmap', { path, device, days }), a.read<Copy>('lens_snapshot', { path, device })])
      .then(([h, c]) => { if (live) setSt({ k, heat: h, copy: c, err: '' }); }).catch((e: unknown) => { if (live) setSt({ k, heat: null, copy: null, err: errText(e) }); });
    return () => { live = false; };
  }, [a, path, device, days, k]);
  const cur = st.k === k ? st : null;
  const heat = cur?.heat ?? null, copy = cur?.copy ?? null;
  const vw = copy?.vw ?? 1280;
  const height = Math.max(heat?.doc_h ?? 0, copy?.doc_h ?? 0, copy?.vh ?? 600);
  const paint = useCallback((v: ViewerApi) => { win.current = v; if (v.doc && heat) drawHeat(v.doc, heat, vw, height, layer); }, [heat, vw, height, layer]);
  useEffect(() => { if (win.current?.doc && heat) drawHeat(win.current.doc, heat, vw, height, layer); }, [heat, vw, height, layer]);
  if (list.err) return <Err m={list.err} />;
  if (!list.d) return <Wait />;
  if (!pages.length) return <p className="lens-empty">No page views kept yet for this period.</p>;
  return (
    <div className="lens-grid" data-testid="lens-heatmaps">
      <div className="lens-top">
        <label className="lens-field"><span>Page</span>
          <select className="lens-select" value={key} onChange={(e) => setKey(e.target.value)} data-testid="lens-page-pick">
            {pages.map((p) => <option key={`${p.path}|${p.device}`} value={`${p.path}|${p.device}`}>{pageName(p)} ({p.views})</option>)}
          </select></label>
        <div className="lens-seg" role="group" aria-label="Show">
          {LAYERS.map(([l, t]) => <button type="button" key={l} className={`lens-seg__b${layer === l ? ' is-on' : ''}`} aria-pressed={layer === l} onClick={() => setLayer(l)}>{t}</button>)}
        </div>
      </div>
      {cur?.err ? <Err m={cur.err} /> : !heat || !copy ? <Wait /> : (
        <>
          <p className="lens-stats"><span><b>{heat.views}</b> views</span><span><b>{heat.clicks}</b> clicks</span><span><b>{heat.rage}</b> rage</span><span><b>{heat.dead}</b> dead</span><span>{DEVICE_WORDS[heat.device]}</span></p>
          {layer !== 'scroll' && heat[layer] === 0 && <p className="lens-empty" data-testid="lens-no-clicks">No {LAYERS.find(([l]) => l === layer)![1].toLowerCase()} on this page in this period.</p>}
          {copy.html ? <LensViewer html={copy.html} vw={vw} height={height} onReady={paint} title={`Heat map of ${heat.path}`} />
            : <p className="lens-empty" data-testid="lens-no-copy">No copy of this page yet. One is taken the next time a visitor opens it.</p>}
          {heat.targets.length > 0 && (
            <ul className="lens-targets" aria-label="Most clicked">
              {heat.targets.map((x) => <li key={x.sel}><code>{x.sel}</code><b>{x.n}</b>{x.r > 0 && <span className="lens-chip lens-chip--r">{x.r} rage</span>}{x.d > 0 && <span className="lens-chip lens-chip--d">{x.d} dead</span>}</li>)}
            </ul>)}
        </>)}
    </div>
  );
}

function LiveTab({ a }: { a: Api }) {
  const { d, err } = useRead<{ rows: LiveRow[]; live: boolean }>(a, 'lens_live', {}, 10_000);
  const [watch, setWatch] = useState<LiveRow | null>(null);
  if (err) return <Err m={err} />;
  if (!d) return <Wait />;
  return (
    <div className="lens-grid" data-testid="lens-live">
      {watch && <WatchLive a={a} session={watch.session} who={`${watch.path ?? '/'} · ${label(watch.channel)}`} onClose={() => setWatch(null)} />}
      {!d.live && <p className="lens-empty">Watching live visitors is off in Settings.</p>}
      <ul className="lens-rows">
        {d.rows.length === 0 && <li className="lens-empty">Nobody who accepted analytics is on the site now.</li>}
        {d.rows.map((r) => (
          <li key={r.session} className="lens-row">
            <span className="lens-row__name">{r.path ?? '/'}</span>
            <span className="lens-muted">{label(r.channel)} · {r.views} pages · since {agoWords(r.started_at)}</span>
            {r.signed_in ? <span className="lens-muted">Signed in: never shown</span>
              : d.live && <button type="button" className="lens-btn lens-btn--main" onClick={() => setWatch(r)} data-testid="lens-watch-btn">Watch page</button>}
          </li>))}
      </ul>
    </div>
  );
}

const FRAME_MS = 2000, RENEW_MS = 5 * 60_000, SLOW_MS = 20_000;
const NO_PICTURE = 'No picture yet. The visitor may have left, moved to another tab, taken back analytics, or opened a page Lens never shows. It appears here as soon as their page answers.';
/** The page a live visitor has open, now. Starting it asks the visitor's browser for a masked frame every 2 seconds; it stops
 *  after 10 minutes unless renewed, or when this closes. Every start is in the audit log. */
function WatchLive({ a, session, who, onClose }: { a: Api; session: string; who: string; onClose: () => void }) {
  const [html, setHtml] = useState<string | null>(null);
  const [pos, setPos] = useState<LensPos | null>(null);
  const [state, setState] = useState<'start' | 'waiting' | 'live' | 'ended'>('start');
  const [err, setErr] = useState('');
  const [slow, setSlow] = useState(false);
  const since = useRef(-1);
  const win = useRef<ViewerApi | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setInterval> | undefined, renew: ReturnType<typeof setInterval> | undefined;
    const poll = async () => {
      try {
        const f = await a.read<Frame>('lens_frame', { session, since: since.current });
        if (!alive) return;
        if (!f.watching) { setState('ended'); return; }
        if (f.waiting || f.seq === undefined) { setState('waiting'); return; }
        if (f.html) { since.current = f.seq; setHtml(f.html); }
        if (f.pos) setPos(f.pos);
        setState(f.stale ? 'waiting' : 'live');
      } catch (e) { if (alive) setErr(errText(e)); }
    };
    a.act('lens_watch', { session }).then(() => {
      if (!alive) return;
      setState('waiting');
      void poll();
      timer = setInterval(() => void poll(), FRAME_MS);
      renew = setInterval(() => void a.act('lens_watch', { session }).catch(() => undefined), RENEW_MS);
    }).catch((e: unknown) => { if (alive) setErr(errText(e)); });
    return () => { alive = false; if (timer) clearInterval(timer); if (renew) clearInterval(renew); void a.act('lens_unwatch', { session }).catch(() => undefined); };
  }, [a, session]);
  // no picture after 20 seconds is said in words, with the reasons, instead of "Connecting" for ever
  useEffect(() => { if (html) return; const t = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(t); }, [html]);
  const at = useRef<LensPos | null>(null);
  const ready = useCallback((v: ViewerApi) => { win.current = v; if (at.current) v.win?.scrollTo(at.current.sx, at.current.sy); }, []);
  useEffect(() => { at.current = pos; if (pos) win.current?.win?.scrollTo(pos.sx, pos.sy); }, [pos, html]);
  return (
    <div className="lens-watch" data-testid="lens-watch">
      <div className="lens-top">
        <b>{who}</b>
        <span className={`lens-dot lens-dot--${state}`} role="status">{state === 'live' ? 'Live' : state === 'ended' ? 'Stopped' : 'Connecting'}</span>
        <button type="button" className="lens-btn" onClick={onClose}>Stop watching</button>
      </div>
      {err ? <Err m={err} />
        : html && pos ? (
          <LensViewer html={html} vw={pos.vw} height={pos.vh} onReady={ready} title={`Live page of ${who}`}>
            <span className="lens-cursor" style={{ transform: `translate(${pos.cx}px, ${pos.cy}px)` }} aria-hidden />
          </LensViewer>)
          : <p className="lens-empty" data-testid="lens-watch-wait">{state === 'ended' ? 'The watch ended.' : slow ? NO_PICTURE : 'Connecting to the visitor\u2019s page. This takes up to 10 seconds.'}</p>}
    </div>
  );
}

function SettingsTab({ a }: { a: Api }) {
  const { d, err } = useRead<Settings>(a, 'lens_settings', {});
  const [form, setForm] = useState<Settings | null>(null);
  const busy = useRef(false); // a second press while it saves does nothing
  const [note, setNote] = useState('');
  const f = form ?? d;
  if (err) return <Err m={err} />;
  if (!f) return <Wait />;
  const save = () => { if (busy.current) return; busy.current = true; setNote(''); a.act('lens_settings_set', { ...f }).then(() => setNote('Saved.')).catch((e: unknown) => setNote(errText(e))).finally(() => { busy.current = false; }); };
  return (
    <form className="lens-card lens-form" onSubmit={(e) => { e.preventDefault(); save(); }} data-testid="lens-settings">
      <label className="lens-check"><input type="checkbox" checked={f.enabled} onChange={(e) => setForm({ ...f, enabled: e.target.checked })} /> Lens on (only visitors who accept analytics, public pages only)</label>
      <label className="lens-check"><input type="checkbox" checked={f.live_enabled} onChange={(e) => setForm({ ...f, live_enabled: e.target.checked })} /> Staff may watch a live visitor&apos;s page</label>
      <label className="lens-field"><span>Share of visits with a replay (%)</span><input className="lens-select" type="number" min={0} max={100} value={f.sample_percent} onChange={(e) => setForm({ ...f, sample_percent: Number(e.target.value) })} /></label>
      <label className="lens-field"><span>Days kept</span><input className="lens-select" type="number" min={7} max={180} value={f.keep_days} onChange={(e) => setForm({ ...f, keep_days: Number(e.target.value) })} /></label>
      <label className="lens-field"><span>Page copies kept in one hour (MB)</span><input className="lens-select" type="number" min={10} max={5000} value={f.copy_hour_mb} onChange={(e) => setForm({ ...f, copy_hour_mb: Number(e.target.value) })} /></label>
      <label className="lens-field"><span>Page copies kept in all (MB, the oldest go first)</span><input className="lens-select" type="number" min={100} max={50000} value={f.copy_total_mb} onChange={(e) => setForm({ ...f, copy_total_mb: Number(e.target.value) })} /></label>
      <div className="lens-bar"><button type="submit" className="lens-btn lens-btn--main">Save</button>{note && <span role="status">{note}</span>}</div>
    </form>
  );
}
