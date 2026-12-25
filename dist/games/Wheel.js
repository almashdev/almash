'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useRef, useState } from 'react';
import { shortScale, wheelSlices, wheelStop } from "./play.js";
import { useGameTheme } from "./theme.js";
// Spin the wheel: 12 slices (the prizes of the table, the most common one on every other slice). The database drew the
// prize; the wheel turns five times and stops inside a slice showing it, often close to a bigger one.
export default function Wheel({ prize, prizes, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const slices = useMemo(() => wheelSlices(prizes), [prizes]);
    const [deg, setDeg] = useState(0);
    const [state, setState] = useState('idle');
    const doneRef = useRef(false);
    const size = 360 / slices.length;
    const finish = () => { if (doneRef.current)
        return; doneRef.current = true; setState('done'); setTimeout(onReveal, reduced ? 600 : 1500); };
    function spin() {
        if (state !== 'idle')
            return;
        const { degrees } = wheelStop(slices, prize.key, Math.random);
        setState('spinning');
        setDeg(degrees);
        if (reduced)
            setTimeout(finish, 50);
        else
            setTimeout(finish, 5200); // in case the transition end is missed
    }
    const arc = (i) => {
        const a0 = ((i * size - 90) * Math.PI) / 180, a1 = (((i + 1) * size - 90) * Math.PI) / 180;
        return `M100,100 L${100 + 96 * Math.cos(a0)},${100 + 96 * Math.sin(a0)} A96,96 0 0,1 ${100 + 96 * Math.cos(a1)},${100 + 96 * Math.sin(a1)} Z`;
    };
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-wheel`, children: [_jsx("span", { className: `${p}-wheel__pin`, "aria-hidden": "true" }), _jsx("svg", { viewBox: "0 0 200 200", role: "img", "aria-label": `A prize wheel with ${slices.length} slices: ${[...new Set(slices.map((s) => s.label))].join(', ')}`, children: _jsxs("g", { className: `${p}-wheel__disc`, style: { transform: `rotate(${deg}deg)`, transition: reduced || state === 'idle' ? 'none' : 'transform 5s cubic-bezier(0.12, 0.6, 0.1, 1)' }, onTransitionEnd: finish, children: [_jsx("circle", { cx: "100", cy: "100", r: "99", fill: t.wheel.ring }), slices.map((s, i) => {
                                    const c = s.key === slices[0].key ? (i % 4 === 0 ? 0 : 2) : 1;
                                    const fill = t.wheel.slices[c], text = t.wheel.text[c];
                                    const mid = i * size + size / 2;
                                    return (_jsxs("g", { children: [_jsx("path", { d: arc(i), fill: fill, stroke: t.wheel.ring, strokeWidth: "1" }), _jsx("text", { x: "100", y: "30", transform: `rotate(${mid} 100 100)`, textAnchor: "middle", fontSize: 13 * shortScale(s.short), fontWeight: "800", fill: text, fontFamily: "inherit", children: s.short })] }, i));
                                }), _jsx("circle", { cx: "100", cy: "100", r: "16", fill: t.wheel.hub, stroke: t.wheel.ring, strokeWidth: "3" })] }) })] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: state === 'spinning' ? 'Spinning...' : state === 'done' ? _jsxs(_Fragment, { children: ["It stopped on ", _jsx("b", { children: prize.label })] }) : '' }), _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: spin, disabled: state !== 'idle', "data-testid": "game-action", children: "Spin the wheel" })] }));
}
