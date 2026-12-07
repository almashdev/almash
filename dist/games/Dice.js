'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { dieFace } from "./play.js";
import { useGameTheme } from "./theme.js";
// Dice roll: two dice tumble and settle. Every roll wins the prize the database drew; the dice are for show.
// With reduced motion they land at once.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function Die({ n, rolling }) {
    const t = useGameTheme();
    const p = t.p;
    return (_jsx("span", { className: `${p}-die${rolling ? ' is-rolling' : ''}`, role: "img", "aria-label": `A die showing ${n}`, children: Array.from({ length: 9 }, (_, i) => _jsx("i", { className: PIPS[n].includes(i) ? 'is-on' : '' }, i)) }));
}
export default function Dice({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const [faces, setFaces] = useState([1, 6]);
    const [state, setState] = useState('idle');
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function roll() {
        if (state !== 'idle')
            return;
        const end = [dieFace(Math.random), dieFace(Math.random)];
        if (reduced) {
            setFaces(end);
            setState('done');
            timers.current.push(setTimeout(onReveal, 700));
            return;
        }
        setState('rolling');
        for (let i = 0; i < 12; i++)
            timers.current.push(setTimeout(() => setFaces([dieFace(Math.random), dieFace(Math.random)]), i * 110));
        timers.current.push(setTimeout(() => { setFaces(end); setState('done'); }, 12 * 110 + 60));
        timers.current.push(setTimeout(onReveal, 12 * 110 + 1500));
    }
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-dice`, "aria-live": "off", children: [_jsx(Die, { n: faces[0], rolling: state === 'rolling' }), _jsx(Die, { n: faces[1], rolling: state === 'rolling' })] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: state === 'done' ? _jsxs(_Fragment, { children: ["You rolled ", faces[0], " and ", faces[1], ". Every roll wins ", _jsx("b", { children: prize.label })] }) : state === 'rolling' ? 'Rolling...' : 'Roll the dice. Every roll wins.' }), _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: roll, disabled: state !== 'idle', "data-testid": "game-action", children: "Roll the dice" })] }));
}
