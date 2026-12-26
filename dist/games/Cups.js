'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { cupSwaps } from "./play.js";
import { useGameTheme } from "./theme.js";
// Cup shuffle: the ball goes under the middle cup, the cups swap places for about three seconds, then the visitor picks
// one. Every cup hides a prize: whichever is picked shows the prize the database drew.
const X = ['0%', '116.67%', '233.33%']; // the three places, in cup widths (each cup is 30% wide, 5% apart)
export default function Cups({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    // place of each cup (cup i sits at place[i])
    const [place, setPlace] = useState([0, 1, 2]);
    const [phase, setPhase] = useState('show');
    const [picked, setPicked] = useState(null);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function shuffle() {
        const swaps = cupSwaps(Math.random);
        setPhase('shuffling');
        if (reduced) {
            let p = [0, 1, 2];
            for (const [a, b] of swaps)
                p = p.map((x) => (x === a ? b : x === b ? a : x));
            setPlace(p);
            setPhase('pick');
            return;
        }
        swaps.forEach(([a, b], i) => {
            timers.current.push(setTimeout(() => setPlace((p) => p.map((x) => (x === a ? b : x === b ? a : x))), 400 + i * 400));
        });
        timers.current.push(setTimeout(() => setPhase('pick'), 400 + swaps.length * 400 + 200));
    }
    function pick(cup) {
        if (phase !== 'pick')
            return;
        setPicked(cup);
        setPhase('done');
        timers.current.push(setTimeout(onReveal, reduced ? 700 : 1600));
    }
    // while they move the cups keep their order in the page (so they glide); to pick, left to right for the keyboard
    const order = phase === 'pick' || phase === 'done' ? [0, 1, 2].sort((a, b) => place[a] - place[b]) : [0, 1, 2];
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsx("div", { className: `${p}-cups`, "aria-hidden": phase === 'shuffling', children: order.map((cup) => {
                    const up = (phase === 'show' && cup === 1) || picked === cup;
                    return (_jsxs("button", { type: "button", className: `${p}-cup${up ? ' is-up' : ''}`, style: { transform: `translateX(${X[place[cup]]})`, left: 0 }, disabled: phase !== 'pick', onClick: () => pick(cup), "aria-label": `Cup ${place[cup] + 1} of 3`, "data-testid": `game-cup-${place[cup] + 1}`, children: [(cup === 1 && phase === 'show') || picked === cup ? _jsx("span", { className: `${p}-ball`, "aria-hidden": "true", children: "\u25CF" }) : null, picked === cup && _jsx("span", { className: `${p}-cup__prize`, children: prize.short }), _jsx("span", { className: `${p}-cup__shape` })] }, cup));
                }) }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: phase === 'show' ? 'The ball is under the middle cup.' : phase === 'shuffling' ? 'Shuffling...' : phase === 'pick' ? 'Pick a cup.' : _jsxs(_Fragment, { children: ["You found ", _jsx("b", { children: prize.label })] }) }), phase === 'show' && _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: shuffle, "data-testid": "game-action", children: "Shuffle the cups" })] }));
}
