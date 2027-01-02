'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { coinFlip } from "./play.js";
import { useGameTheme } from "./theme.js";
// Coin flip: call heads or tails, the coin spins in the air and lands. Right call or not, the prize is
// the one the database drew; the coin is for show. With reduced motion it lands at once.
export default function Coin({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const [call, setCall] = useState(null);
    const [side, setSide] = useState(null);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function flip(c) {
        if (call)
            return;
        const s = coinFlip(Math.random);
        setCall(c);
        timers.current.push(setTimeout(() => setSide(s), reduced ? 50 : 1700));
        timers.current.push(setTimeout(onReveal, reduced ? 700 : 3000));
    }
    const spinning = call !== null && side === null;
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-coin${spinning && !reduced ? ' is-spinning' : ''}${side === 'tails' ? ' is-tails' : ''}`, "aria-hidden": "true", children: [_jsxs("span", { className: `${p}-coin__face ${p}-coin__heads`, children: [t.mark, _jsx("small", { children: "Heads" })] }), _jsxs("span", { className: `${p}-coin__face ${p}-coin__tails`, children: ["\u2605", _jsx("small", { children: "Tails" })] })] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: side ? _jsxs(_Fragment, { children: ["It landed on ", side, ". ", side === call ? 'Good call!' : 'Not this time, but', " You win ", _jsx("b", { children: prize.label })] })
                    : call ? `You called ${call}. Flipping...` : 'Call it: heads or tails?' }), _jsxs("div", { className: `${p}-row`, children: [_jsx("button", { type: "button", className: t.primary, onClick: () => flip('heads'), disabled: call !== null, "data-testid": "game-action", children: "Heads" }), _jsx("button", { type: "button", className: t.ghost, onClick: () => flip('tails'), disabled: call !== null, "data-testid": "game-call-tails", children: "Tails" })] })] }));
}
