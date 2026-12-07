'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { useGameTheme } from "./theme.js";
// Prize drop: a capsule machine. Turn the handle, a capsule drops down the chute, bounces and pops
// open on the prize the database drew. With reduced motion it drops and opens at once.
export default function Drop({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const [phase, setPhase] = useState('idle');
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function turn() {
        if (phase !== 'idle')
            return;
        if (reduced) {
            setPhase('open');
            timers.current.push(setTimeout(onReveal, 700));
            return;
        }
        setPhase('turning');
        timers.current.push(setTimeout(() => setPhase('dropped'), 900));
        timers.current.push(setTimeout(() => setPhase('open'), 2100));
        timers.current.push(setTimeout(onReveal, 3300));
    }
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-drop is-${phase}`, "aria-hidden": "true", children: [_jsx("span", { className: `${p}-drop__globe`, children: Array.from({ length: 7 }, (_, i) => _jsx("i", { style: { ['--k']: i } }, i)) }), _jsxs("span", { className: `${p}-drop__body`, children: [_jsx("span", { className: `${p}-drop__handle` }), _jsx("span", { className: `${p}-drop__chute` })] }), _jsxs("span", { className: `${p}-drop__capsule`, children: [_jsx("span", { className: `${p}-drop__top` }), _jsx("span", { className: `${p}-drop__prize`, children: phase === 'open' ? prize.short : '' }), _jsx("span", { className: `${p}-drop__bottom` })] })] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: phase === 'open' ? _jsxs(_Fragment, { children: ["Your capsule holds ", _jsx("b", { children: prize.label })] }) : phase === 'idle' ? 'Turn the handle for a prize capsule.' : 'Here it comes...' }), _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: turn, disabled: phase !== 'idle', "data-testid": "game-action", children: "Turn the handle" })] }));
}
