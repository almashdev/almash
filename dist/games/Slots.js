'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { slotStops, slotStrip } from "./play.js";
import { useGameTheme } from "./theme.js";
// Slot machine: three reels of the prize table's words spin and stop one after another on the drawn prize, three
// in a row on the middle line. The rare prizes are on the reels once each and often pass by just before a stop. With
// reduced motion the reels show the result at once.
const ROW = 44, REPEAT = 4;
export default function Slots({ prize, prizes, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const strip = useMemo(() => slotStrip(prizes), [prizes]);
    const [stops, setStops] = useState(null);
    const [stopped, setStopped] = useState(0);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    const L = strip.length;
    function pull() {
        if (stops)
            return;
        const s = slotStops(strip, prize.key, Math.random);
        setStops(s);
        if (reduced) {
            setStopped(3);
            timers.current.push(setTimeout(onReveal, 700));
            return;
        }
        [1300, 1900, 2500].forEach((t, i) => timers.current.push(setTimeout(() => setStopped(i + 1), t)));
        timers.current.push(setTimeout(onReveal, 3700));
    }
    // the top row of the window: the stop sits on the middle row, in the last copies of the strip so the reel turns
    const top = (i) => (stops ? (REPEAT - 1) * L + stops[i] - 1 : 0);
    const reels = [0, 1, 2];
    const done = stopped === 3;
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-slots`, role: "img", "aria-label": done ? `Three reels showing ${prize.short}, ${prize.short}, ${prize.short}` : `Three slot reels with the prizes ${[...new Set(strip.map((s) => s.short))].join(', ')}`, children: [reels.map((i) => (_jsx("div", { className: `${p}-reel`, children: _jsx("ul", { className: `${p}-reel__strip`, style: { transform: `translateY(${-top(i) * ROW}px)`, transitionDuration: reduced || !stops ? '0ms' : `${1300 + i * 600}ms` }, children: Array.from({ length: REPEAT }, (_, k) => strip.map((s, j) => _jsx("li", { className: s.key === strip[0].key ? '' : 'is-big', "data-long": s.short.length > 4 || undefined, children: s.short }, `${k}-${j}`))) }) }, i))), _jsx("span", { className: `${p}-slots__line`, "aria-hidden": "true" })] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: done ? _jsxs(_Fragment, { children: ["Three in a row: ", _jsx("b", { children: prize.label })] }) : stops ? 'Spinning...' : 'Pull the lever. Every spin wins.' }), _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: pull, disabled: Boolean(stops), "data-testid": "game-action", children: "Pull the lever" })] }));
}
