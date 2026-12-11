'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { useGameTheme } from "./theme.js";
// Pick a door (first made for Ajar: a door left ajar). Three doors; whichever is picked swings open on the prize the
// database drew. With reduced motion it opens at once.
export default function Doors({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const [picked, setPicked] = useState(null);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function pick(i) {
        if (picked !== null)
            return;
        setPicked(i);
        timers.current.push(setTimeout(onReveal, reduced ? 600 : 1500));
    }
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsx("div", { className: "doors", children: [0, 1, 2].map((i) => (_jsx("button", { type: "button", className: picked === i ? 'open' : '', onClick: () => pick(i), disabled: picked !== null, "aria-label": `Open door ${i + 1} of 3`, "data-testid": i === 0 ? 'game-action' : `game-door-${i + 1}`, children: picked === i ? prize.short : i + 1 }, i))) }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: picked !== null ? _jsxs(_Fragment, { children: ["Door ", picked + 1, " opens on ", _jsx("b", { children: prize.label })] }) : `Pick a door. Every door opens on a ${t.words.prize}.` })] }));
}
