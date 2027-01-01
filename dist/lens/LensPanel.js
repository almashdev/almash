'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CHANNEL_LABEL, DEVICE_WORDS, agoWords, heatRadius, pageName, stateAt } from "./model.js";
function api(endpoint) {
    return {
        async read(what, p = {}) {
            const q = new URLSearchParams({ what });
            for (const [k, v] of Object.entries(p))
                if (v !== undefined && v !== '')
                    q.set(k, String(v));
            const r = await fetch(`${endpoint}?${q}`, { cache: 'no-store', credentials: 'same-origin' });
            const j = (await r.json());
            if (!r.ok)
                throw new Error(j.error ?? 'Could not load.');
            return j;
        },
        async act(action, p = {}) {
            const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...p }), credentials: 'same-origin' });
            const j = (await r.json());
            if (!r.ok)
                throw new Error(j.error ?? 'That did not work.');
            return j;
        }
    };
}
const errText = (e) => (e instanceof Error ? e.message : 'Could not load.');
const label = (ch) => CHANNEL_LABEL[ch] ?? ch;
function useRead(a, what, p, every = 0) {
    const key = what + JSON.stringify(p);
    const [st, setSt] = useState({ k: '', d: null, err: '' });
    useEffect(() => {
        let live = true;
        const load = () => a.read(what, JSON.parse(key.slice(what.length)))
            .then((x) => { if (live)
            setSt({ k: key, d: x, err: '' }); })
            .catch((e) => { if (live)
            setSt({ k: key, d: null, err: errText(e) }); });
        void load();
        const t = every ? setInterval(() => { if (document.visibilityState === 'visible')
            void load(); }, every) : undefined;
        return () => { live = false; if (t)
            clearInterval(t); };
    }, [a, what, key, every]);
    const cur = st.k === key ? st : null;
    return { d: cur?.d ?? null, err: cur?.err ?? '' };
}
const Wait = () => _jsx("p", { className: "lens-empty", role: "status", children: "Loading." });
const Err = ({ m }) => _jsx("p", { className: "lens-error", role: "alert", children: m });
// ------------------------------------------------------------------ the picture of a page
const STILL = '<style>*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}html{scroll-behavior:auto!important}</style>';
const withStill = (html) => (html.includes('</head>') ? html.replace('</head>', `${STILL}</head>`) : STILL + html);
/** A masked copy drawn as a picture: a sandboxed frame without scripts, scaled to the width available. */
export function LensViewer({ html, vw, height, onReady, children, title }) {
    const box = useRef(null);
    const frame = useRef(null);
    const [scale, setScale] = useState(1);
    useLayoutEffect(() => {
        const el = box.current;
        if (!el)
            return;
        const fit = () => setScale(Math.min(1, el.clientWidth / vw));
        fit();
        const ro = new ResizeObserver(fit);
        ro.observe(el);
        return () => ro.disconnect();
    }, [vw]);
    useEffect(() => {
        const f = frame.current;
        if (!f)
            return;
        const ready = () => onReady?.({ win: f.contentWindow, doc: f.contentDocument });
        f.addEventListener('load', ready);
        // a small copy may have loaded before this listener was added; the copy's own address tells it from the empty page a frame starts as
        if (f.contentDocument?.readyState === 'complete' && f.contentWindow?.location.href === 'about:srcdoc')
            ready();
        return () => f.removeEventListener('load', ready);
    }, [html, onReady]);
    return (_jsx("div", { className: "lens-view", ref: box, style: { height: Math.round(height * scale) }, "data-testid": "lens-viewer", children: _jsxs("div", { className: "lens-view__stage", style: { width: vw, height, transform: `scale(${scale})` }, children: [_jsx("iframe", { ref: frame, title: title, sandbox: "allow-same-origin", srcDoc: withStill(html), width: vw, height: height, className: "lens-view__frame", tabIndex: -1 }), children] }) }));
}
export function LensPanel({ endpoint = '/api/staff/lens', admin = false }) {
    const a = useMemo(() => api(endpoint), [endpoint]);
    const [tab, setTab] = useState('overview');
    const [days, setDays] = useState(7);
    const [focus, setFocus] = useState(null);
    const tabs = [['overview', 'Overview'], ['recordings', 'Recordings'], ['heat', 'Heat maps'], ['live', 'Live'], ...(admin ? [['settings', 'Settings']] : [])];
    return (_jsxs("div", { className: "lens", "data-testid": "lens", children: [_jsxs("div", { className: "lens-top", children: [_jsx("div", { className: "lens-seg", role: "tablist", "aria-label": "Lens", children: tabs.map(([k, l]) => _jsx("button", { type: "button", role: "tab", className: `lens-seg__b${tab === k ? ' is-on' : ''}`, "aria-selected": tab === k, onClick: () => setTab(k), "data-testid": `lens-tab-${k}`, children: l }, k)) }), tab !== 'live' && tab !== 'settings' && (_jsxs("label", { className: "lens-field", children: [_jsx("span", { children: "Last" }), _jsx("select", { className: "lens-select", value: days, onChange: (e) => setDays(Number(e.target.value)), children: [7, 30, 90].map((d) => _jsxs("option", { value: d, children: [d, " days"] }, d)) })] }))] }), tab === 'overview' && _jsx(OverviewTab, { a: a, days: days, onHeat: (p) => { setFocus(p); setTab('heat'); }, onRecs: () => setTab('recordings') }), tab === 'recordings' && _jsx(RecordingsTab, { a: a, days: days }), tab === 'heat' && _jsx(HeatTab, { a: a, days: days, focus: focus }), tab === 'live' && _jsx(LiveTab, { a: a }), tab === 'settings' && admin && _jsx(SettingsTab, { a: a })] }));
}
function OverviewTab({ a, days, onHeat, onRecs }) {
    const { d, err } = useRead(a, 'lens_overview', { days });
    if (err)
        return _jsx(Err, { m: err });
    if (!d)
        return _jsx(Wait, {});
    const t = d.totals;
    const ai = d.channels.filter((c) => c.group === 'ai').reduce((s, c) => s + c.sessions, 0);
    const top = Math.max(1, ...d.channels.map((c) => c.sessions));
    return (_jsxs("div", { className: "lens-grid", children: [_jsxs("div", { className: "lens-tiles", "data-testid": "lens-tiles", children: [_jsxs("div", { className: "lens-tile", children: [_jsx("span", { children: "Page views" }), _jsx("b", { children: t.views }), _jsxs("small", { children: [t.sessions, " ", t.sessions === 1 ? "visit" : "visits"] })] }), _jsxs("div", { className: "lens-tile", children: [_jsx("span", { children: "Rage clicks" }), _jsx("b", { children: t.rage })] }), _jsxs("div", { className: "lens-tile", children: [_jsx("span", { children: "Dead clicks" }), _jsx("b", { children: t.dead })] }), _jsxs("div", { className: "lens-tile", children: [_jsx("span", { children: "Read on average" }), _jsxs("b", { children: [t.avg_depth, "%"] }), _jsx("small", { children: "of the page" })] })] }), _jsxs("section", { className: "lens-card", "aria-labelledby": "lens-trouble", children: [_jsx("h2", { id: "lens-trouble", children: "Where people get stuck" }), d.pages.length ? (_jsx("ul", { className: "lens-rows", "data-testid": "lens-trouble", children: d.pages.map((p) => (_jsxs("li", { className: "lens-row", children: [_jsx("span", { className: "lens-row__name", children: pageName(p) }), _jsxs("span", { className: "lens-chip lens-chip--r", children: [p.rage, " rage"] }), _jsxs("span", { className: "lens-chip lens-chip--d", children: [p.dead, " dead"] }), _jsx("button", { type: "button", className: "lens-btn", onClick: () => onHeat({ path: p.path, device: p.device }), children: "Heat map" })] }, `${p.path}|${p.device}`))) })) : _jsx("p", { className: "lens-empty", children: "No rage or dead clicks in this period." }), _jsx("button", { type: "button", className: "lens-btn", onClick: onRecs, children: "Watch recordings" })] }), _jsxs("section", { className: "lens-card", "aria-labelledby": "lens-chan", children: [_jsx("h2", { id: "lens-chan", children: "Where visits came from" }), ai > 0 && _jsxs("p", { className: "lens-ai", "data-testid": "lens-ai", children: [_jsx("b", { children: ai }), " from AI answer engines (", Math.round((ai / Math.max(d.sessions, 1)) * 100), "%)"] }), d.channels.length ? (_jsx("ul", { className: "lens-bars", "data-testid": "lens-channels", children: d.channels.map((c) => (_jsxs("li", { children: [_jsx("span", { className: "lens-bars__k", children: label(c.channel) }), _jsx("span", { className: "lens-bars__t", children: _jsx("span", { className: `lens-bars__b lens-bars__b--${c.group}`, style: { width: `${Math.max(3, (c.sessions / top) * 100)}%` } }) }), _jsx("b", { children: c.sessions })] }, c.channel))) })) : _jsx("p", { className: "lens-empty", children: "No visits kept yet." })] })] }));
}
function RecordingsTab({ a, days }) {
    const [kind, setKind] = useState('any');
    const { d, err } = useRead(a, 'lens_recordings', { days, kind });
    const [open, setOpen] = useState(null);
    const pick = useCallback((v) => setOpen(v), []);
    return (_jsxs("div", { className: "lens-grid", "data-testid": "lens-recordings", children: [_jsx("div", { className: "lens-seg", role: "group", "aria-label": "Show", children: [['any', 'Trouble'], ['rage', 'Rage'], ['dead', 'Dead'], ['all', 'All']].map(([k, l]) => _jsx("button", { type: "button", className: `lens-seg__b${kind === k ? ' is-on' : ''}`, "aria-pressed": kind === k, onClick: () => { setKind(k); setOpen(null); }, children: l }, k)) }), err ? _jsx(Err, { m: err }) : !d ? _jsx(Wait, {}) : (_jsxs("div", { className: `lens-split${open ? ' is-open' : ''}`, children: [_jsxs("ul", { className: "lens-rows", children: [d.rows.length === 0 && _jsx("li", { className: "lens-empty", children: "No recordings in this period." }), d.rows.map((r) => (_jsx("li", { children: _jsxs("button", { type: "button", className: `lens-row lens-row--btn${open === r.view ? ' is-on' : ''}`, onClick: () => setOpen(r.view), "data-testid": "lens-rec", children: [_jsx("span", { className: "lens-row__name", children: pageName(r) }), _jsxs("span", { className: "lens-muted", children: [label(r.channel), " \u00B7 ", agoWords(r.at), " \u00B7 ", r.seconds, "s \u00B7 read ", r.depth, "%"] }), r.rage > 0 && _jsxs("span", { className: "lens-chip lens-chip--r", children: [r.rage, " rage"] }), r.dead > 0 && _jsxs("span", { className: "lens-chip lens-chip--d", children: [r.dead, " dead"] })] }) }, r.view)))] }), open && _jsxs("div", { className: "lens-grid", children: [_jsx(Player, { a: a, view: open, onOpen: pick }, open), _jsx("button", { type: "button", className: "lens-btn", onClick: () => setOpen(null), children: "Close" })] })] }))] }));
}
const SPEEDS = [1, 2, 4];
function Player({ a, view, onOpen }) {
    const [st, setSt] = useState({ rec: null, copy: null, err: '' });
    const { rec, copy, err } = st;
    const [t, setT] = useState(0);
    const [playOn, setPlay] = useState(true);
    const [speed, setSpeed] = useState(1);
    const win = useRef(null);
    useEffect(() => {
        let live = true;
        Promise.all([a.read('lens_recording', { view }), a.read('lens_snapshot', { view })])
            .then(([r, c]) => { if (live)
            setSt({ rec: r, copy: c, err: '' }); }).catch((e) => { if (live)
            setSt({ rec: null, copy: null, err: errText(e) }); });
        return () => { live = false; };
    }, [a, view]);
    const end = useMemo(() => (rec?.track.length ? rec.track[rec.track.length - 1][0] + 1500 : 3000), [rec]);
    const play = playOn && t < end;
    useEffect(() => {
        if (!play || !rec)
            return;
        let last = performance.now(), raf = 0;
        const tick = (now) => { const dt = (now - last) * speed; last = now; setT((x) => Math.min(end, x + dt)); raf = requestAnimationFrame(tick); };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [play, rec, speed, end]);
    const s = useMemo(() => (rec ? stateAt(rec.track, t) : { cx: 0, cy: 0, sy: 0 }), [rec, t]);
    useEffect(() => { win.current?.win?.scrollTo(0, s.sy); }, [s.sy]);
    const ready = useCallback((v) => { win.current = v; v.win?.scrollTo(0, s.sy); }, [s.sy]);
    if (err)
        return _jsx(Err, { m: err });
    if (!rec || !copy)
        return _jsx(Wait, {});
    if (!copy.html)
        return _jsx("p", { className: "lens-empty", children: "This copy is no longer kept." });
    const clicks = rec.track.filter((e) => e[1] === 2 && e[0] <= t && t - e[0] < 700);
    return (_jsxs("div", { className: "lens-grid", "data-testid": "lens-player", children: [_jsxs(LensViewer, { html: copy.html, vw: rec.vw, height: rec.vh, onReady: ready, title: `Replay of ${rec.path}`, children: [_jsx("span", { className: "lens-cursor", style: { transform: `translate(${s.cx}px, ${s.cy}px)` }, "aria-hidden": true }), clicks.map((c) => _jsx("span", { className: "lens-ripple", style: { left: c[2], top: c[3] }, "aria-hidden": true }, c[0]))] }), _jsxs("div", { className: "lens-bar", children: [_jsx("button", { type: "button", className: "lens-btn lens-btn--main", onClick: () => { if (t >= end) {
                            setT(0);
                            setPlay(true);
                        }
                        else
                            setPlay((p) => !p); }, "data-testid": "lens-play", children: play ? 'Pause' : t >= end ? 'Replay' : 'Play' }), _jsx("input", { type: "range", min: 0, max: end, value: Math.min(t, end), onChange: (e) => { setT(Number(e.target.value)); setPlay(false); }, "aria-label": "Position", className: "lens-range" }), _jsxs("button", { type: "button", className: "lens-btn", onClick: () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]), "aria-label": "Speed", children: [speed, "x"] })] }), rec.others.length > 1 && (_jsx("p", { className: "lens-steps", children: rec.others.map((o) => _jsxs("button", { type: "button", className: `lens-step${o.view === view ? ' is-on' : ''}`, onClick: () => onOpen(o.view), children: [o.path, o.rage + o.dead ? ' !' : ''] }, o.view)) }))] }));
}
const LAYERS = [['clicks', 'Clicks'], ['rage', 'Rage clicks'], ['dead', 'Dead clicks'], ['scroll', 'How far they read']];
function drawHeat(doc, h, vw, height, layer) {
    doc.getElementById('lens-heat')?.remove();
    const c = doc.createElement('canvas');
    c.id = 'lens-heat';
    c.width = vw;
    c.height = height;
    c.setAttribute('style', `position:absolute;left:0;top:0;width:${vw}px;height:${height}px;pointer-events:none;z-index:2147483647`);
    doc.documentElement.appendChild(c);
    const g = c.getContext('2d');
    if (!g)
        return;
    if (layer === 'scroll') {
        h.depth.forEach((pct, i) => {
            const y0 = (i / 10) * height, y1 = ((i + 1) / 10) * height;
            g.fillStyle = `rgba(185,28,28,${(0.12 + (1 - pct / 100) * 0.55).toFixed(2)})`;
            g.fillRect(0, y0, vw, y1 - y0);
            g.fillStyle = '#fff';
            g.font = 'bold 18px sans-serif';
            g.fillText(`${pct}% reach ${(i + 1) * 10}%`, 12, y0 + 26);
        });
        return;
    }
    const val = (x) => (layer === 'clicks' ? x.n : layer === 'rage' ? x.r : x.d);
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
function HeatTab({ a, days, focus }) {
    const list = useRead(a, 'lens_pages', { days });
    const pages = list.d?.pages ?? [];
    const first = pages.find((p) => p.path === focus?.path && p.device === focus?.device) ?? pages.find((p) => p.has_copy) ?? pages[0];
    const [chosen, setKey] = useState('');
    const key = chosen || (first ? `${first.path}|${first.device}` : '');
    const [layer, setLayer] = useState('clicks');
    const [path, device] = key.split('|');
    const [st, setSt] = useState({ k: '', heat: null, copy: null, err: '' });
    const win = useRef(null);
    const k = `${path}|${device}|${days}`;
    useEffect(() => {
        if (!path)
            return;
        let live = true;
        Promise.all([a.read('lens_heatmap', { path, device, days }), a.read('lens_snapshot', { path, device })])
            .then(([h, c]) => { if (live)
            setSt({ k, heat: h, copy: c, err: '' }); }).catch((e) => { if (live)
            setSt({ k, heat: null, copy: null, err: errText(e) }); });
        return () => { live = false; };
    }, [a, path, device, days, k]);
    const cur = st.k === k ? st : null;
    const heat = cur?.heat ?? null, copy = cur?.copy ?? null;
    const vw = copy?.vw ?? 1280;
    const height = Math.max(heat?.doc_h ?? 0, copy?.doc_h ?? 0, copy?.vh ?? 600);
    const paint = useCallback((v) => { win.current = v; if (v.doc && heat)
        drawHeat(v.doc, heat, vw, height, layer); }, [heat, vw, height, layer]);
    useEffect(() => { if (win.current?.doc && heat)
        drawHeat(win.current.doc, heat, vw, height, layer); }, [heat, vw, height, layer]);
    if (list.err)
        return _jsx(Err, { m: list.err });
    if (!list.d)
        return _jsx(Wait, {});
    if (!pages.length)
        return _jsx("p", { className: "lens-empty", children: "No page views kept yet for this period." });
    return (_jsxs("div", { className: "lens-grid", "data-testid": "lens-heatmaps", children: [_jsxs("div", { className: "lens-top", children: [_jsxs("label", { className: "lens-field", children: [_jsx("span", { children: "Page" }), _jsx("select", { className: "lens-select", value: key, onChange: (e) => setKey(e.target.value), "data-testid": "lens-page-pick", children: pages.map((p) => _jsxs("option", { value: `${p.path}|${p.device}`, children: [pageName(p), " (", p.views, ")"] }, `${p.path}|${p.device}`)) })] }), _jsx("div", { className: "lens-seg", role: "group", "aria-label": "Show", children: LAYERS.map(([l, t]) => _jsx("button", { type: "button", className: `lens-seg__b${layer === l ? ' is-on' : ''}`, "aria-pressed": layer === l, onClick: () => setLayer(l), children: t }, l)) })] }), cur?.err ? _jsx(Err, { m: cur.err }) : !heat || !copy ? _jsx(Wait, {}) : (_jsxs(_Fragment, { children: [_jsxs("p", { className: "lens-stats", children: [_jsxs("span", { children: [_jsx("b", { children: heat.views }), " views"] }), _jsxs("span", { children: [_jsx("b", { children: heat.clicks }), " clicks"] }), _jsxs("span", { children: [_jsx("b", { children: heat.rage }), " rage"] }), _jsxs("span", { children: [_jsx("b", { children: heat.dead }), " dead"] }), _jsx("span", { children: DEVICE_WORDS[heat.device] })] }), layer !== 'scroll' && heat[layer] === 0 && _jsxs("p", { className: "lens-empty", "data-testid": "lens-no-clicks", children: ["No ", LAYERS.find(([l]) => l === layer)[1].toLowerCase(), " on this page in this period."] }), copy.html ? _jsx(LensViewer, { html: copy.html, vw: vw, height: height, onReady: paint, title: `Heat map of ${heat.path}` })
                        : _jsx("p", { className: "lens-empty", "data-testid": "lens-no-copy", children: "No copy of this page yet. One is taken the next time a visitor opens it." }), heat.targets.length > 0 && (_jsx("ul", { className: "lens-targets", "aria-label": "Most clicked", children: heat.targets.map((x) => _jsxs("li", { children: [_jsx("code", { children: x.sel }), _jsx("b", { children: x.n }), x.r > 0 && _jsxs("span", { className: "lens-chip lens-chip--r", children: [x.r, " rage"] }), x.d > 0 && _jsxs("span", { className: "lens-chip lens-chip--d", children: [x.d, " dead"] })] }, x.sel)) }))] }))] }));
}
function LiveTab({ a }) {
    const { d, err } = useRead(a, 'lens_live', {}, 10_000);
    const [watch, setWatch] = useState(null);
    if (err)
        return _jsx(Err, { m: err });
    if (!d)
        return _jsx(Wait, {});
    return (_jsxs("div", { className: "lens-grid", "data-testid": "lens-live", children: [watch && _jsx(WatchLive, { a: a, session: watch.session, who: `${watch.path ?? '/'} · ${label(watch.channel)}`, onClose: () => setWatch(null) }), !d.live && _jsx("p", { className: "lens-empty", children: "Watching live visitors is off in Settings." }), _jsxs("ul", { className: "lens-rows", children: [d.rows.length === 0 && _jsx("li", { className: "lens-empty", children: "Nobody who accepted analytics is on the site now." }), d.rows.map((r) => (_jsxs("li", { className: "lens-row", children: [_jsx("span", { className: "lens-row__name", children: r.path ?? '/' }), _jsxs("span", { className: "lens-muted", children: [label(r.channel), " \u00B7 ", r.views, " pages \u00B7 since ", agoWords(r.started_at)] }), r.signed_in ? _jsx("span", { className: "lens-muted", children: "Signed in: never shown" })
                                : d.live && _jsx("button", { type: "button", className: "lens-btn lens-btn--main", onClick: () => setWatch(r), "data-testid": "lens-watch-btn", children: "Watch page" })] }, r.session)))] })] }));
}
const FRAME_MS = 2000, RENEW_MS = 5 * 60_000, SLOW_MS = 20_000;
const NO_PICTURE = 'No picture yet. The visitor may have left, moved to another tab, taken back analytics, or opened a page Lens never shows. It appears here as soon as their page answers.';
/** The page a live visitor has open, now. Starting it asks the visitor's browser for a masked frame every 2 seconds; it stops
 *  after 10 minutes unless renewed, or when this closes. Every start is in the audit log. */
function WatchLive({ a, session, who, onClose }) {
    const [html, setHtml] = useState(null);
    const [pos, setPos] = useState(null);
    const [state, setState] = useState('start');
    const [err, setErr] = useState('');
    const [slow, setSlow] = useState(false);
    const since = useRef(-1);
    const win = useRef(null);
    useEffect(() => {
        let alive = true;
        let timer, renew;
        const poll = async () => {
            try {
                const f = await a.read('lens_frame', { session, since: since.current });
                if (!alive)
                    return;
                if (!f.watching) {
                    setState('ended');
                    return;
                }
                if (f.waiting || f.seq === undefined) {
                    setState('waiting');
                    return;
                }
                if (f.html) {
                    since.current = f.seq;
                    setHtml(f.html);
                }
                if (f.pos)
                    setPos(f.pos);
                setState(f.stale ? 'waiting' : 'live');
            }
            catch (e) {
                if (alive)
                    setErr(errText(e));
            }
        };
        a.act('lens_watch', { session }).then(() => {
            if (!alive)
                return;
            setState('waiting');
            void poll();
            timer = setInterval(() => void poll(), FRAME_MS);
            renew = setInterval(() => void a.act('lens_watch', { session }).catch(() => undefined), RENEW_MS);
        }).catch((e) => { if (alive)
            setErr(errText(e)); });
        return () => { alive = false; if (timer)
            clearInterval(timer); if (renew)
            clearInterval(renew); void a.act('lens_unwatch', { session }).catch(() => undefined); };
    }, [a, session]);
    // no picture after 20 seconds is said in words, with the reasons, instead of "Connecting" for ever
    useEffect(() => { if (html)
        return; const t = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(t); }, [html]);
    const at = useRef(null);
    const ready = useCallback((v) => { win.current = v; if (at.current)
        v.win?.scrollTo(at.current.sx, at.current.sy); }, []);
    useEffect(() => { at.current = pos; if (pos)
        win.current?.win?.scrollTo(pos.sx, pos.sy); }, [pos, html]);
    return (_jsxs("div", { className: "lens-watch", "data-testid": "lens-watch", children: [_jsxs("div", { className: "lens-top", children: [_jsx("b", { children: who }), _jsx("span", { className: `lens-dot lens-dot--${state}`, role: "status", children: state === 'live' ? 'Live' : state === 'ended' ? 'Stopped' : 'Connecting' }), _jsx("button", { type: "button", className: "lens-btn", onClick: onClose, children: "Stop watching" })] }), err ? _jsx(Err, { m: err })
                : html && pos ? (_jsx(LensViewer, { html: html, vw: pos.vw, height: pos.vh, onReady: ready, title: `Live page of ${who}`, children: _jsx("span", { className: "lens-cursor", style: { transform: `translate(${pos.cx}px, ${pos.cy}px)` }, "aria-hidden": true }) }))
                    : _jsx("p", { className: "lens-empty", "data-testid": "lens-watch-wait", children: state === 'ended' ? 'The watch ended.' : slow ? NO_PICTURE : 'Connecting to the visitor\u2019s page. This takes up to 10 seconds.' })] }));
}
function SettingsTab({ a }) {
    const { d, err } = useRead(a, 'lens_settings', {});
    const [form, setForm] = useState(null);
    const busy = useRef(false); // a second press while it saves does nothing
    const [note, setNote] = useState('');
    const f = form ?? d;
    if (err)
        return _jsx(Err, { m: err });
    if (!f)
        return _jsx(Wait, {});
    const save = () => { if (busy.current)
        return; busy.current = true; setNote(''); a.act('lens_settings_set', { ...f }).then(() => setNote('Saved.')).catch((e) => setNote(errText(e))).finally(() => { busy.current = false; }); };
    return (_jsxs("form", { className: "lens-card lens-form", onSubmit: (e) => { e.preventDefault(); save(); }, "data-testid": "lens-settings", children: [_jsxs("label", { className: "lens-check", children: [_jsx("input", { type: "checkbox", checked: f.enabled, onChange: (e) => setForm({ ...f, enabled: e.target.checked }) }), " Lens on (only visitors who accept analytics, public pages only)"] }), _jsxs("label", { className: "lens-check", children: [_jsx("input", { type: "checkbox", checked: f.live_enabled, onChange: (e) => setForm({ ...f, live_enabled: e.target.checked }) }), " Staff may watch a live visitor's page"] }), _jsxs("label", { className: "lens-field", children: [_jsx("span", { children: "Share of visits with a replay (%)" }), _jsx("input", { className: "lens-select", type: "number", min: 0, max: 100, value: f.sample_percent, onChange: (e) => setForm({ ...f, sample_percent: Number(e.target.value) }) })] }), _jsxs("label", { className: "lens-field", children: [_jsx("span", { children: "Days kept" }), _jsx("input", { className: "lens-select", type: "number", min: 7, max: 180, value: f.keep_days, onChange: (e) => setForm({ ...f, keep_days: Number(e.target.value) }) })] }), _jsxs("label", { className: "lens-field", children: [_jsx("span", { children: "Page copies kept in one hour (MB)" }), _jsx("input", { className: "lens-select", type: "number", min: 10, max: 5000, value: f.copy_hour_mb, onChange: (e) => setForm({ ...f, copy_hour_mb: Number(e.target.value) }) })] }), _jsxs("label", { className: "lens-field", children: [_jsx("span", { children: "Page copies kept in all (MB, the oldest go first)" }), _jsx("input", { className: "lens-select", type: "number", min: 100, max: 50000, value: f.copy_total_mb, onChange: (e) => setForm({ ...f, copy_total_mb: Number(e.target.value) }) })] }), _jsxs("div", { className: "lens-bar", children: [_jsx("button", { type: "submit", className: "lens-btn lens-btn--main", children: "Save" }), note && _jsx("span", { role: "status", children: note })] })] }));
}
