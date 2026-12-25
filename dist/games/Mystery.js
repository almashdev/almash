'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { MYSTERY_BOXES } from "./play.js";
import { useGameTheme } from "./theme.js";
// Mystery box: three closed gift boxes; pick one and it shakes and opens on the prize the database drew. The
// other two stay shut. With reduced motion the box opens at once.
export default function Mystery({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const [picked, setPicked] = useState(null);
    const [open, setOpen] = useState(false);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function pick(i) {
        if (picked !== null)
            return;
        setPicked(i);
        timers.current.push(setTimeout(() => setOpen(true), reduced ? 50 : 1100));
        timers.current.push(setTimeout(onReveal, reduced ? 700 : 2500));
    }
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsx("div", { className: `${p}-boxes`, children: Array.from({ length: MYSTERY_BOXES }, (_, i) => (_jsxs("button", { type: "button", className: `${p}-box${picked === i ? (open ? ' is-open' : ' is-shaking') : ''}`, onClick: () => pick(i), disabled: picked !== null, "aria-label": `Box ${i + 1} of ${MYSTERY_BOXES}`, "data-testid": `game-box-${i + 1}`, children: [_jsx("span", { className: `${p}-box__lid`, "aria-hidden": "true" }), _jsx("span", { className: `${p}-box__base`, "aria-hidden": "true", children: picked === i && open ? _jsx("b", { "data-long": prize.short.length > 4 || undefined, children: prize.short }) : '?' })] }, i))) }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: open ? _jsxs(_Fragment, { children: ["Box ", picked + 1, " holds ", _jsx("b", { children: prize.label })] }) : picked !== null ? 'Opening...' : `Pick a box. Every box holds a ${t.words.prize}.` })] }));
}
