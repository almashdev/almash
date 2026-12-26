'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A small "who is here" card for a home page: how many people are on the site, today and this week, on a turning globe. Counts
// only, from the same signed-in route: a dot is a city, nobody can be opened. Draws on a plain canvas (44 KB of outlines), and
// only once it is on screen; the full map is one tap away.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSETS, SOUTHERN_ONTARIO, filesAt } from "./config.js";
import { readPalette } from "./palette.js";
import { useLiveMap } from "./use-live-map.js";
import { useDark } from "./theme.js";
export function VisitorPulse({ endpoint, initial, href, home = SOUTHERN_ONTARIO, theme = 'auto', assets = ASSETS, title = 'On the site now', linkText = 'Open the live map' }) {
    const root = useRef(null), stage = useRef(null), view = useRef(null);
    const { data, refused } = useLiveMap(endpoint, initial, { light: false }), dark = useDark(root, theme), [ready, setReady] = useState(false), homeKey = home.join(',');
    const pins = useMemo(() => (data?.pins ?? []).filter((p) => p.kind === 'visitor' && p.live && p.lat !== null).map((p) => ({ id: p.id, lng: p.lng, lat: p.lat, kind: p.kind, live: true, level: null, score: 1 })), [data]);
    useEffect(() => {
        const box = stage.current;
        if (!box)
            return;
        let gone = false, mine = null;
        const start = async () => {
            const { CanvasMap } = await import("./canvas.js");
            if (gone || !root.current)
                return;
            const m = new CanvasMap(box, { select: () => undefined, moved: () => undefined }, { files: filesAt(assets), home: homeKey.split(',').map(Number), detail: false, lite: true, palette: readPalette(root.current, dark), scale: 1, wall: false });
            m.view('globe');
            if (!(await m.start()) || gone) {
                m.destroy();
                return;
            }
            mine = view.current = m;
            setReady(true);
        };
        const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) {
            o.disconnect();
            void start();
        } }, { rootMargin: '200px' });
        o.observe(box);
        return () => { gone = true; o.disconnect(); view.current = null; mine?.destroy(); };
    }, [assets, homeKey]); // eslint-disable-line react-hooks/exhaustive-deps -- a theme change repaints below
    useEffect(() => { if (view.current && root.current)
        view.current.restyle(readPalette(root.current, dark)); }, [dark, ready]);
    useEffect(() => { view.current?.setPins(pins); }, [pins, ready]);
    if (refused && !data)
        return null;
    return (_jsxs("section", { ref: root, className: "lm lm-pulse", "data-theme": dark ? 'dark' : 'light', "aria-label": title, children: [_jsx("div", { className: "lm-pulse__globe", children: _jsx("div", { ref: stage, className: "lm-stage", "aria-hidden": "true" }) }), _jsxs("div", { className: "lm-pulse__text", children: [_jsxs("p", { className: "lm-pulse__now", children: [_jsx("b", { children: data ? data.live_now : '...' }), _jsx("span", { children: title })] }), _jsx("p", { className: "lm-pulse__rest", children: data ? `${data.today} today, ${data.days.reduce((a, d) => a + d.n, 0)} in the last 7 days` : 'Loading' }), _jsx("a", { className: "lm-btn", href: href, children: linkText })] })] }));
}
