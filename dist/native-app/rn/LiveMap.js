import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';
import { pollDue } from "../../live/poll.js";
import { createLiveFeed } from "../../live-map/feed.js";
import { NOW_IDLE_MS, NOW_MS, REFRESH_MS, SOUTHERN_ONTARIO, STREETS, WORLD, ATTRIBUTION, filesAt, inBounds, overlaps } from "../../live-map/config.js";
import { ago, kindWords, onMap, pageOf, placeOf, readLiveData, rowWords, sortPins, sourceWords, spent, spread, weight } from "../../live-map/model.js";
import { DARK, LIGHT, pinColour } from "../../live-map/palette.js";
import { NO_TILES, mapStyle, readStatus } from "../../live-map/style.js";
import { Button, Card, H2, P, Row } from './ui';
import { VisitorMap } from './VisitorMap';
import { space, type, useTheme } from './theme';
const ml = (() => { try {
    const m = require('@maplibre/maplibre-react-native');
    return m.Map && m.Camera && m.GeoJSONSource && m.Layer ? m : null;
}
catch {
    return null;
} })();
const LIST = 8;
/** The answer the page brought or the one the map asked for by itself, whichever is newer. */
function useFeed(raw, ask) {
    const [fed, set] = useState({ data: null, refused: null, failed: false });
    const now = useRef({ raw, ask });
    now.current = { raw, ask };
    const on = !!ask, touched = useRef(0);
    useEffect(() => {
        if (!on)
            return;
        let last = { full: Date.now(), now: 0 };
        const awake = () => AppState.currentState === 'active', due = (k, every, idle) => () => {
            const t = Date.now();
            if (!awake() || !pollDue(t, last[k], touched.current, every, idle))
                return false;
            last = { ...last, [k]: t };
            return true;
        };
        touched.current = Date.now();
        const feed = createLiveFeed({ ask: (q) => now.current.ask(q), set, initial: now.current.raw, dueFull: due('full', REFRESH_MS), dueNow: due('now', NOW_MS, NOW_IDLE_MS) });
        const t = setInterval(feed.tick, NOW_MS), s = AppState.addEventListener('change', (a) => { if (a === 'active') {
            touched.current = Date.now();
            feed.wake();
        } });
        return () => { feed.stop(); clearInterval(t); s.remove(); };
    }, [on]);
    const given = useMemo(() => readLiveData(raw), [raw]);
    const touch = () => { touched.current = Date.now(); };
    if (fed.refused && !fed.data)
        return { ...fed, touch };
    return { ...fed, touch, data: fed.data && (!given || Date.parse(fed.data.at) >= Date.parse(given.at)) ? fed.data : given };
}
export function LiveMap({ site, data: raw, ask, home = SOUTHERN_ONTARIO, area = 'Area', onOpen, b, colours, words = { lead: 'Lead', order: 'Order' } }) {
    const { c, dark, look } = useTheme();
    const { data, refused, failed, touch } = useFeed(raw, ask);
    const pins = useMemo(() => sortPins(data?.pins ?? []), [data]);
    const [tiles, setTiles] = useState(NO_TILES), [sel, setSel] = useState(null), [world, setWorld] = useState(false);
    // the native map takes the phone's drawing for a moment when it starts: the page slides in and shows its count and list first
    const [up, setUp] = useState(false);
    useEffect(() => { const t = setTimeout(() => setUp(true), 450); return () => clearTimeout(t); }, []);
    const camera = useRef(null), source = useRef(null), files = useMemo(() => filesAt(`${site.replace(/\/$/, '')}/live-map`), [site]);
    const palette = useMemo(() => (dark ? { ...DARK, ...colours?.dark } : { ...LIGHT, ...colours?.light }), [dark, colours]);
    useEffect(() => {
        if (!ml)
            return;
        // the bundled map is drawn at once; the street tiles go under the pins when they answer, asked again each minute until then
        let stop, late, again, gone = false;
        const askTiles = () => {
            stop = new AbortController();
            const s = stop;
            late = setTimeout(() => s.abort(), 5000);
            fetch(files.status, { signal: s.signal }).then(async (r) => { if (!r.ok && r.status !== 404)
                throw new Error(String(r.status)); const t = r.ok ? readStatus(await r.json()) : NO_TILES; if (!gone)
                setTiles(t); })
                .catch(() => { if (!gone)
                again = setTimeout(askTiles, 60_000); }).finally(() => clearTimeout(late));
        };
        askTiles();
        return () => { gone = true; stop.abort(); clearTimeout(late); clearTimeout(again); };
    }, [files]);
    const wide = home[2] - home[0] > 200;
    const style = useMemo(() => mapStyle({ files, tiles, palette, detail: !wide && overlaps(home, STREETS), tileUrl: (p) => `pmtiles://${p}` }), [files, tiles, palette, wide, home]);
    const placed = pins.filter((p) => p.lat !== null && p.lng !== null);
    const shape = useMemo(() => {
        const at = new Map(spread(placed.map((p) => ({ id: p.id, lng: p.lng, lat: p.lat }))).map((x) => [x.id, x]));
        return { type: 'FeatureCollection', features: placed.map((p) => ({ type: 'Feature', id: p.id, geometry: { type: 'Point', coordinates: [at.get(p.id).lng, at.get(p.id).lat] },
                properties: { id: p.id, kind: p.kind, c: pinColour(p, palette), hot: p.level === 'hot' ? 1 : 0, live: p.live ? 1 : 0, w: weight(p) } })) };
    }, [pins, palette]); // eslint-disable-line react-hooks/exhaustive-deps -- placed comes from pins
    const outside = world || wide ? 0 : placed.filter((p) => !inBounds(p.lng, p.lat, home)).length;
    const frame = (w) => { setWorld(w); setSel(null); camera.current?.fitBounds(w ? WORLD : home, { padding: { top: 24, bottom: 24, left: 24, right: 24 }, duration: 700 }); };
    const show = (p) => { setSel(p.id); if (p.lat !== null)
        camera.current?.easeTo({ center: [p.lng, p.lat], zoom: inBounds(p.lng, p.lat, STREETS) ? 10 : 5, duration: 600 }); };
    // an open card is still read when its person leaves
    const was = useRef(null), found = pins.find((p) => p.id === sel);
    if (found)
        was.current = found;
    const one = found ?? (sel && was.current?.id === sel ? { ...was.current, live: false } : undefined);
    const press = (e) => {
        const f = e.nativeEvent?.features?.[0];
        if (!f)
            return;
        const center = f.geometry?.coordinates;
        if (f.properties?.cluster_id !== undefined) {
            if (center)
                void Promise.resolve(source.current?.getClusterExpansionZoom(Number(f.properties.cluster_id))).catch(() => undefined).then((z) => camera.current?.easeTo({ center, zoom: Math.min(14, (z ?? 9) + 0.2), duration: 500 }));
            return;
        }
        setSel(String(f.properties?.id ?? '') || null);
    };
    // written in full: an iPhone reads the short form ['+', x] as the word "+", and the edge of a circle then falls back to black
    const sum = (k) => [['+', ['accumulated'], ['get', k]], ['get', k]];
    const is = (k) => ['==', ['get', k], 1], col = ['get', 'c'], alone = ['!', ['has', 'point_count']];
    const live = pins.filter((p) => p.live || p.kind !== 'visitor').slice(0, LIST);
    if (refused && !data)
        return _jsx(P, { quiet: true, children: refused });
    if (!data)
        return b ? _jsx(VisitorMap, { b: b }) : _jsx(P, { quiet: true, children: "The visitors could not be loaded." });
    return (_jsxs(View, { style: { gap: space.m }, onTouchStart: touch, children: [!ml ? (b ? _jsx(VisitorMap, { b: b }) : null) : (_jsxs(View, { style: { height: 380, borderRadius: look.inner, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: palette.water }, children: [up ? _jsxs(ml.Map, { style: { flex: 1 }, mapStyle: style, attribution: false, logo: false, compass: false, touchRotate: false, touchPitch: false, accessibilityLabel: `${data.live_now} on the site now. The list below says the same.`, children: [_jsx(ml.Camera, { ref: camera, initialViewState: { bounds: home, padding: { top: 24, bottom: 24, left: 24, right: 24 } }, maxZoom: 14 }), _jsxs(ml.GeoJSONSource, { ref: source, id: "pins", data: shape, cluster: true, clusterRadius: 34, clusterMaxZoom: 12, clusterProperties: { hot: sum('hot'), live: sum('live') }, onPress: press, hitbox: { top: 22, right: 22, bottom: 22, left: 22 }, children: [_jsx(ml.Layer, { id: "pin-glow", type: "circle", filter: ['all', alone, is('live')], paint: { 'circle-color': col, 'circle-radius': 15, 'circle-opacity': 0.25 } }), _jsx(ml.Layer, { id: "pin", type: "circle", filter: alone, paint: { 'circle-color': ['case', ['==', ['get', 'kind'], 'lead'], palette.bubble, col], 'circle-radius': ['case', is('hot'), 7.5, 6.5],
                                            'circle-stroke-color': ['case', ['==', ['get', 'kind'], 'lead'], col, ['==', ['get', 'kind'], 'order'], '#ffffff', palette.halo], 'circle-stroke-width': ['match', ['get', 'kind'], 'lead', 3.2, 'order', 2.4, 1.5] } }), _jsx(ml.Layer, { id: "cluster", type: "circle", filter: ['has', 'point_count'], paint: { 'circle-color': palette.bubble, 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 18, 40, 22], 'circle-stroke-width': 3,
                                            'circle-stroke-color': ['case', ['>', ['to-number', ['get', 'hot'], 0], 0], palette.hot, ['>', ['to-number', ['get', 'live'], 0], 0], palette.visitor, palette.past] } }), _jsx(ml.Layer, { id: "cluster-n", type: "symbol", filter: ['has', 'point_count'], layout: { 'text-field': ['to-string', ['get', 'point_count']], 'text-font': ['noto-medium'], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': palette['bubble-ink'] } })] })] }) : null, _jsx(Pressable, { accessibilityRole: "link", onPress: () => void Linking.openURL(ATTRIBUTION.href), hitSlop: 12, style: { position: 'absolute', right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: c.card, borderTopLeftRadius: 6 }, children: _jsxs(Text, { style: [look.words, { color: c.text2, fontSize: 11 }], children: ['\u00a9', " ", ATTRIBUTION.text] }) })] })), ml && !wide ? _jsxs(View, { style: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s }, children: [_jsx(Button, { kind: world ? 'quiet' : 'primary', title: area, onPress: () => frame(false) }), _jsx(Button, { kind: world ? 'primary' : 'quiet', title: outside ? `World, ${outside} more` : 'World', onPress: () => frame(true) })] }) : null, _jsxs(Text, { accessibilityLiveRegion: "polite", style: [look.strong, { color: c.text, fontSize: type.body }], children: [data.live_now, " on the site now, ", data.today, " today", data.stale || failed ? ' (not the newest)' : ''] }), ml && onMap(pins, words) ? _jsx(P, { quiet: true, children: onMap(pins, words) }) : null, refused ? _jsx(P, { quiet: true, children: refused }) : null, one ? (_jsxs(Card, { children: [_jsx(H2, { children: placeOf(one) }), _jsx(P, { children: kindWords(one, words) }), _jsx(P, { quiet: true, children: [one.title, pageOf({ title: null, path: one.path }), one.source ? sourceWords(one.source) : null, spent(one.seconds)].filter(Boolean).join(', ') }), one.href && onOpen ? _jsx(Button, { title: `Open ${(one.kind === 'order' ? words.order : words.lead).toLowerCase()}`, onPress: () => onOpen(one.href) }) : null, _jsx(Button, { kind: "quiet", title: "Close", onPress: () => setSel(null) })] })) : null, live.map((p) => _jsx(Row, { title: placeOf(p), detail: rowWords(p, words).join(', '), trailing: p.live ? spent(p.seconds) ?? 'now' : p.at ? ago(p.at, Date.parse(data.at)) : undefined, tone: p.live ? 'ok' : undefined, onPress: () => show(p) }, p.id)), !pins.length ? _jsx(P, { quiet: true, children: "No one is on the site right now." }) : null] }));
}
