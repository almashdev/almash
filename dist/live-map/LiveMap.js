'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// The Live map for staff screens: who is on the site now, today and in the last 7 days, and the leads and orders, on a street
// map or a globe, with a list beside it that says the same in words. The brand gives the route, the area it frames first, its
// words and (in CSS) its colours. The map engine loads only when this is on a page. Wiring: README.md.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AGE_NOTE_MS, ASSETS, ATTRIBUTION, SOUTHERN_ONTARIO, STREETS, filesAt, inBounds, overlaps } from "./config.js";
import { LAYERS, ago, busiest, kindWords, inLayer, pageOf, placeOf, rowWords, sortPins, sourceWords, spent, weight } from "./model.js";
import { readPalette } from "./palette.js";
import { useLiveMap } from "./use-live-map.js";
import { useDark } from "./theme.js";
const WORDS = { title: 'Live map', area: 'Area', lead: 'Lead', order: 'Order', leads: 'Leads and orders', empty: 'No one is on the site right now. New visitors show here within a minute.' };
const LIST = 60;
/** Where a floating card stands beside its pin, inside the map. */
const floatAt = (at) => ({ left: Math.max(12, Math.min(at.x + 330 > at.w ? at.x - 316 : at.x + 20, at.w - 308)), top: Math.max(12, Math.min(at.y - 60, at.h - 290)) });
export function LiveMap({ endpoint, initial, home = SOUTHERN_ONTARIO, homeCountry = 'CA', words, theme = 'auto', assets = ASSETS, layers, wall: startWall = false, now = Date.now }) {
    const w = { ...WORDS, ...words };
    const root = useRef(null), stage = useRef(null), view = useRef(null), card = useRef(null);
    const { data, refused, failed } = useLiveMap(endpoint, initial);
    const [on, setOn] = useState(layers ?? LAYERS.map((l) => l.layer));
    const [heat, setHeat] = useState(false);
    const [mode, setMode] = useState('home');
    const [seen, setSeen] = useState(null);
    const [picked, pick] = useState(null);
    const [tab, setTab] = useState('people');
    const [engine, setEngine] = useState('loading');
    const [wall, setWall] = useState(startWall);
    const [clock, tick] = useState(() => (data ? Date.parse(data.at) : 0));
    const pageDark = useDark(root, theme), dark = wall || pageDark;
    const worldly = home[2] - home[0] > 200, homeKey = home.join(',');
    const pins = useMemo(() => sortPins(data?.pins ?? []), [data]);
    const shown = useMemo(() => pins.filter((p) => on.some((l) => inLayer(p, l))), [pins, on]);
    const placed = useMemo(() => shown.filter((p) => p.lat !== null && p.lng !== null), [shown]);
    /** the browser took the map's graphics away: the plain canvas draws from then on */
    const [flat, setFlat] = useState(false);
    const latest = useRef({ placed, heat, mode, dark });
    latest.current = { placed, heat, mode, dark };
    useEffect(() => { tick(now()); const t = setInterval(() => tick(now()), 10_000); return () => clearInterval(t); }, [data, now]);
    const give = useCallback((m, list) => m.setPins(list.map((p) => ({ id: p.id, lng: p.lng, lat: p.lat, kind: p.kind, live: p.live, level: p.level, colour: p.colour ?? null, score: weight(p) }))), []);
    /** an open card goes along with its pin: straight to its style while the map moves, in the state when it rests */
    const open = useRef(null);
    open.current = picked?.at ? picked.id : null;
    const follow = useCallback((rest) => {
        const id = open.current, at = id ? view.current?.spotOf(id) : null;
        if (!id || !at)
            return;
        if (rest) {
            pick((o) => (o?.id === id ? { id, at } : o));
            return;
        }
        const f = at.w >= 640 ? floatAt(at) : null, el = card.current;
        if (f && el) {
            el.style.left = `${f.left}px`;
            el.style.top = `${f.top}px`;
        }
    }, []);
    /** the theme the map was last drawn in */
    const painted = useRef(dark);
    // ---- the engine: WebGL, or a plain canvas when it is missing or fails to start
    useEffect(() => {
        const box = stage.current;
        if (!box || !root.current)
            return;
        let gone = false, mine = null;
        setEngine('loading');
        void (async () => {
            const [gl, plain] = [await import("./engine.js"), () => import("./canvas.js")];
            if (gone)
                return;
            const bounds = homeKey.split(',').map(Number), size = wall ? Math.max(1, Math.min(2, Math.min(box.clientWidth / 1100, box.clientHeight / 640))) : 1;
            // on a phone the full screen is held in a hand: it moves, with one finger
            const full = wall && !startWall && matchMedia('(pointer: coarse)').matches;
            const o = { files: filesAt(assets), home: bounds, detail: !worldly && overlaps(bounds, STREETS), palette: readPalette(root.current, latest.current.dark), scale: full ? 1 : size, wall: wall && !full, full };
            painted.current = latest.current.dark;
            const ev = { select: (id, at) => pick(id ? { id, at } : null), moved: (b) => { setSeen(b); follow(true); }, moving: () => follow(false), lost: () => { if (!gone)
                    setFlat(true); } };
            const open = async (m) => { mine = m; if (await m.start())
                return true; m.destroy(); mine = null; box.replaceChildren(); box.className = 'lm-stage'; return false; };
            const ok = (!flat && gl.hasWebGL() && (await open(new gl.MapEngine(box, ev, o)))) || (!gone && (await open(new (await plain()).CanvasMap(box, ev, o))));
            if (gone) {
                mine?.destroy();
                return;
            }
            setEngine(ok ? 'ready' : 'none');
            const m = mine;
            if (!m)
                return;
            view.current = m;
            const { placed: p, heat: h, mode: v } = latest.current;
            give(m, p);
            m.setHeat(h);
            if (v !== 'home')
                m.view(v);
        })();
        return () => { gone = true; view.current = null; mine?.destroy(); box.replaceChildren(); };
        // the palette alone is swapped below without starting again
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [assets, homeKey, worldly, wall, flat, give]);
    useEffect(() => { if (view.current && root.current && painted.current !== dark) {
        painted.current = dark;
        view.current.restyle(readPalette(root.current, dark));
    } }, [dark, engine]);
    useEffect(() => { if (view.current)
        give(view.current, placed); }, [placed, give, engine]);
    useEffect(() => { view.current?.setHeat(heat); }, [heat, engine]);
    // ---- a wall screen: the browser's full screen, or the whole window where that is not allowed
    const enter = () => { setWall(true); pick(null); void root.current?.requestFullscreen?.().catch(() => undefined); };
    const leave = useCallback(() => { setWall(false); if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined); }, []);
    useEffect(() => {
        if (!wall)
            return;
        const change = () => { if (!document.fullscreenElement)
            setWall(false); }, key = (e) => { if (e.key === 'Escape')
            leave(); };
        document.addEventListener('fullscreenchange', change);
        document.addEventListener('keydown', key);
        const over = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.removeEventListener('fullscreenchange', change); document.removeEventListener('keydown', key); document.body.style.overflow = over; };
    }, [wall, leave]);
    const go = (m) => { setMode(m); pick(null); view.current?.view(m); };
    const opener = useRef(null);
    const choose = (p, from) => { opener.current = from; if (p.lat !== null && view.current) {
        if (mode === 'globe')
            pick({ id: p.id, at: null });
        view.current.focus(p.id);
    }
    else
        pick({ id: p.id, at: null }); };
    const close = () => { pick(null); opener.current?.focus(); opener.current = null; };
    // an open card is still read when its person leaves
    const was = useRef(null), found = picked ? pins.find((p) => p.id === picked.id) ?? null : null;
    if (!picked)
        was.current = null;
    else if (found)
        was.current = found;
    const one = found ?? (picked && was.current?.id === picked.id ? { ...was.current, live: false } : null);
    useEffect(() => { if (one && opener.current)
        card.current?.focus(); /* only when it opens */ }, [one?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const out = seen && mode !== 'globe' ? placed.filter((p) => ![0, 360, -360].some((d) => inBounds(p.lng + d, p.lat, seen))) : [];
    const age = data ? clock - Date.parse(data.at) : 0, late = !!data && (data.stale || failed || age > AGE_NOTE_MS);
    const week = data?.days.reduce((a, d) => a + d.n, 0) ?? 0;
    const places = useMemo(() => busiest(placed, 12), [placed]);
    const rows = wall ? shown.filter((p) => p.live || p.kind !== 'visitor').slice(0, 9) : shown.slice(0, LIST);
    const label = (l) => (l === 'leads' ? w.leads : LAYERS.find((x) => x.layer === l).label);
    const total = (l) => pins.filter((p) => inLayer(p, l)).length;
    const box = stage.current;
    const floats = picked?.at && box && box.clientWidth >= 640 ? floatAt(picked.at) : null;
    return (_jsxs("section", { ref: root, className: "lm", "data-theme": dark ? 'dark' : 'light', "data-wall": wall || undefined, "data-engine": engine, "aria-label": w.title, children: [_jsxs("header", { className: "lm-head", children: [_jsx("h2", { className: "lm-title", children: w.title }), _jsxs("dl", { className: "lm-numbers", children: [_jsxs("div", { "data-live": true, children: [_jsx("dt", { children: "On the site now" }), _jsx("dd", { children: data ? data.live_now : '...' })] }), _jsxs("div", { children: [_jsx("dt", { children: "Today" }), _jsx("dd", { children: data ? data.today : '...' })] }), _jsxs("div", { children: [_jsx("dt", { children: "Last 7 days" }), _jsx("dd", { children: data ? week : '...' })] })] }), _jsx("button", { type: "button", className: "lm-btn lm-full", onClick: wall ? leave : enter, children: wall ? 'Close full screen' : 'Full screen' })] }), _jsx("p", { className: "lm-sr", role: "status", children: data ? `${data.live_now} on the site now` : '' }), data && (late || refused) ? _jsxs("p", { className: "lm-note", "data-late": true, role: refused ? 'alert' : undefined, children: [refused ? `${refused} ` : failed ? 'The connection is away. Trying again. ' : data.stale ? 'New data is not coming in. ' : '', "Shown as of ", ago(data.at, clock), "."] }) : null, _jsx("div", { className: "lm-bar", children: _jsxs("div", { className: "lm-chips", role: "group", "aria-label": "What the map shows", children: [LAYERS.map(({ layer }) => _jsxs("button", { type: "button", className: "lm-chip", "data-layer": layer, "aria-pressed": on.includes(layer), onClick: () => { pick(null); setOn((o) => (o.includes(layer) ? o.filter((x) => x !== layer) : [...o, layer])); }, children: [_jsx("i", { "aria-hidden": "true" }), label(layer), " ", data ? _jsx("b", { children: total(layer) }) : null] }, layer)), _jsxs("button", { type: "button", className: "lm-chip", "data-layer": "heat", "aria-pressed": heat, onClick: () => setHeat((h) => !h), children: [_jsx("i", { "aria-hidden": "true" }), "Hot spots"] })] }) }), _jsxs("div", { className: "lm-body", children: [_jsxs("div", { className: "lm-map", children: [_jsx("div", { ref: stage, className: "lm-stage" }), engine === 'none' ? _jsx("p", { className: "lm-over", children: "The map cannot be drawn in this browser. The list has everything it shows." })
                                : refused && !data ? _jsx("p", { className: "lm-over", role: "alert", children: refused })
                                    : !data ? _jsx("p", { className: "lm-over", role: "status", children: failed ? 'The visitors could not be loaded. Trying again.' : 'Loading the map' })
                                        : on.length === 0 ? _jsx("p", { className: "lm-over", children: "Turn on a layer to see people on the map." })
                                            : shown.length === 0 ? _jsx("p", { className: "lm-over", children: w.empty }) : null, _jsx("div", { className: "lm-views", role: "group", "aria-label": "Map view", children: (worldly ? [['home', 'Map'], ['globe', 'Globe']] : [['home', w.area], ['world', 'World'], ['globe', 'Globe']]).map(([m, name]) => _jsx("button", { type: "button", "aria-pressed": mode === m, onClick: () => go(m), children: name }, m)) }), _jsxs("div", { className: "lm-zoom", children: [_jsx("button", { type: "button", "aria-label": "Zoom in", onClick: () => view.current?.zoomBy(1), children: "+" }), _jsx("button", { type: "button", "aria-label": "Zoom out", onClick: () => view.current?.zoomBy(-1), children: "\u2212" })] }), out.length ? _jsxs("button", { type: "button", className: "lm-out", onClick: () => go(worldly ? 'home' : 'world'), children: [out.length, " outside this view ", _jsxs("b", { children: ["Show ", out.length === 1 ? 'it' : 'all'] })] }) : null, _jsx("p", { className: "lm-credit", children: _jsxs("a", { href: ATTRIBUTION.href, target: "_blank", rel: "noreferrer", title: ATTRIBUTION.detail, children: ["\u00A9 ", ATTRIBUTION.text] }) }), one ? _jsxs("div", { ref: card, className: "lm-card", role: "dialog", "aria-label": kindWords(one, w), tabIndex: -1, style: floats ?? undefined, "data-floats": floats ? '' : undefined, onKeyDown: (e) => { if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    close();
                                } }, children: [_jsx("button", { type: "button", className: "lm-x", "aria-label": "Close", onClick: close, children: "\u00D7" }), _jsxs("p", { className: "lm-kind", children: [_jsx(Dot, { p: one }), kindWords(one, w), one.brand ? ` on ${one.brand}` : ''] }), _jsx("p", { className: "lm-place", children: placeOf(one, homeCountry) }), _jsxs("dl", { children: [one.title ? _jsxs("div", { children: [_jsx("dt", { children: "About" }), _jsx("dd", { children: one.title })] }) : null, one.path ? _jsxs("div", { children: [_jsx("dt", { children: "Page" }), _jsx("dd", { children: pageOf({ title: null, path: one.path }) })] }) : null, one.source ? _jsxs("div", { children: [_jsx("dt", { children: "Came from" }), _jsx("dd", { children: sourceWords(one.source) })] }) : null, spent(one.seconds) ? _jsxs("div", { children: [_jsx("dt", { children: "Time on the site" }), _jsx("dd", { children: spent(one.seconds) })] }) : null, one.device ? _jsxs("div", { children: [_jsx("dt", { children: "Device" }), _jsx("dd", { children: one.device[0].toUpperCase() + one.device.slice(1) })] }) : null, !one.live && one.at ? _jsxs("div", { children: [_jsx("dt", { children: one.kind === 'visitor' ? 'Last seen' : 'Came in' }), _jsx("dd", { children: ago(one.at, clock) })] }) : null] }), one.href ? _jsxs("a", { className: "lm-btn lm-go", href: one.href, children: ["Open ", one.kind === 'order' ? w.order.toLowerCase() : one.kind === 'lead' ? w.lead.toLowerCase() : 'visit'] }) : null] }) : null] }), _jsxs("div", { className: "lm-side", children: [wall ? null : _jsxs("div", { className: "lm-tabs", role: "group", "aria-label": "The list", children: [_jsx("button", { type: "button", "aria-pressed": tab === 'people', onClick: () => setTab('people'), children: "People" }), _jsx("button", { type: "button", "aria-pressed": tab === 'places', onClick: () => setTab('places'), children: "Places" })] }), tab === 'people' || wall ? _jsxs("ul", { className: "lm-list", "aria-label": "People", children: [rows.map((p) => _jsx("li", { children: _jsxs("button", { type: "button", "aria-current": one?.id === p.id || undefined, onClick: (e) => choose(p, e.currentTarget), children: [_jsx(Dot, { p: p }), _jsxs("span", { className: "lm-row", children: [_jsx("b", { children: placeOf(p, homeCountry) }), _jsx("small", { children: [p.brand, ...rowWords(p, w)].filter(Boolean).join(' · ') })] }), _jsx("time", { children: p.live ? spent(p.seconds) ?? 'now' : ago(p.at, clock) })] }) }, p.id)), !rows.length && data ? _jsx("li", { className: "lm-none", children: "No one to list yet." }) : null, !wall && shown.length > LIST ? _jsxs("li", { className: "lm-none", children: ["The ", LIST, " newest of ", shown.length, "."] }) : null] }) : _jsxs("ul", { className: "lm-list", "aria-label": "Places", children: [places.map((q) => _jsx("li", { children: _jsxs("button", { type: "button", onClick: () => { pick(null); view.current?.flyTo(q.lng, q.lat); }, children: [_jsxs("span", { className: "lm-row", children: [_jsx("b", { children: q.name }), _jsx("small", { children: q.live ? `${q.live} now` : 'None now' })] }), _jsx("time", { children: q.n })] }) }, q.key)), !places.length && data ? _jsx("li", { className: "lm-none", children: "No places yet." }) : null] }), data?.unplaced ? _jsxs("p", { className: "lm-foot", children: [data.unplaced, " without a known place", on.length ? ', in the list only' : '', "."] }) : null] })] })] }));
}
/** The pin's own shape beside its words: a dot, a ring for a lead, a dot in a ring for an order. */
function Dot({ p }) {
    const tone = p.kind === 'order' ? 'order' : p.kind === 'lead' ? p.level ?? 'cool' : p.live ? 'visitor' : 'past';
    return _jsx("i", { className: "lm-dot", "data-kind": p.kind, "data-live": p.live || undefined, style: { ['--c']: p.colour ?? `var(--lm-${tone})` }, "aria-hidden": "true" });
}
