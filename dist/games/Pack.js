'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'react';
import { packCards, tearProgress, TORN } from "./play.js";
import { useGameTheme } from "./theme.js";
// The card pack: a sealed foil pack in the brand's look. The visitor tears the strip along the top (drag across it, tap it
// a few times, or press the button); five cards fan out and turn one by one, and the last one is the prize the
// database drew. A rare prize turns as a holographic card. The brand's own picture cards only (theme pack.art), never a real trading
// card design or brand. With reduced motion the pack opens and every card shows at once.
const FLIP_MS = 520;
export default function Pack({ prize, reduced, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const cards = useMemo(() => packCards(Math.random, 5, t.pack.art), [t.pack.art]);
    const [torn, setTorn] = useState(0);
    const [open, setOpen] = useState(false);
    const [shown, setShown] = useState(0); // cards turned over
    const drag = useRef(null);
    const timers = useRef([]);
    useEffect(() => () => timers.current.forEach(clearTimeout), []);
    function tearOpen() {
        if (open)
            return;
        setTorn(1);
        setOpen(true);
        if (reduced) {
            setShown(cards.length);
            timers.current.push(setTimeout(onReveal, 600));
            return;
        }
        cards.forEach((_, i) => timers.current.push(setTimeout(() => setShown(i + 1), 450 + i * FLIP_MS)));
        timers.current.push(setTimeout(onReveal, 450 + cards.length * FLIP_MS + 1100));
    }
    const tear = (t) => { setTorn(t); if (t >= TORN)
        tearOpen(); };
    const onDown = (e) => {
        if (open)
            return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = { x0: e.clientX, w: e.currentTarget.getBoundingClientRect().width, moved: false };
    };
    const onMove = (e) => {
        const d = drag.current;
        if (!d || open)
            return;
        const t = tearProgress(d.x0, e.clientX, d.w);
        if (t > 0.04)
            d.moved = true;
        if (t > torn)
            tear(t);
    };
    const onUp = () => { drag.current = null; };
    // a tap (or Enter on the strip) tears a third
    const onTap = () => { if (!open && !drag.current?.moved)
        tear(Math.min(1, torn + 0.34)); };
    const last = shown === cards.length;
    const now = shown > 0 ? cards[shown - 1] : null;
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-pack${open ? ' is-open' : ''}`, children: [!open && (_jsxs("div", { className: `${p}-pack__sealed`, style: { ['--torn']: torn }, children: [_jsx("button", { type: "button", className: `${p}-pack__strip`, "aria-label": "Tear the strip along the top of the pack", onPointerDown: onDown, onPointerMove: onMove, onPointerUp: onUp, onPointerCancel: onUp, onClick: onTap, children: _jsx("span", { className: `${p}-pack__tear`, "aria-hidden": "true" }) }), _jsxs("div", { className: `${p}-pack__face`, "aria-hidden": "true", children: [_jsx("span", { className: `${p}-pack__brand`, children: t.pack.brand }), _jsx("span", { className: `${p}-pack__sub`, children: t.pack.sub }), _jsx("span", { className: `${p}-pack__count`, children: "5 cards inside" })] })] })), open && (_jsx("ol", { className: `${p}-pack__fan`, "aria-label": "The cards in the pack", children: cards.map((c, i) => {
                            const up = i < shown;
                            const prizeCard = c.kind === 'prize';
                            return (_jsxs("li", { className: `${p}-pcard${up ? ' is-up' : ''}${prizeCard ? ' is-prize' : ''}${prizeCard && prize.rare ? ' is-holo' : ''}`, style: { ['--i']: i, ['--n']: cards.length, ['--h']: c.kind === 'art' ? c.hue : 0 }, children: [_jsx("span", { className: `${p}-pcard__back`, "aria-hidden": "true", children: t.mark }), _jsx("span", { className: `${p}-pcard__front`, children: c.kind === 'art' ? _jsxs(_Fragment, { children: [_jsx("span", { className: `${p}-pcard__art`, "aria-hidden": "true" }), _jsx("span", { className: `${p}-pcard__title`, children: c.title })] })
                                            : _jsxs(_Fragment, { children: [_jsx("span", { className: `${p}-pcard__win`, "data-long": prize.short.length > 4 || undefined, children: prize.short }), _jsx("span", { className: `${p}-pcard__title`, children: prize.label })] }) })] }, i));
                        }) }))] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: last ? _jsxs(_Fragment, { children: ["The last card: ", _jsx("b", { children: prize.label })] }) : now?.kind === 'art' ? `Card ${shown} of ${cards.length}: ${now.title}` : open ? 'Opening the pack...' : torn > 0 ? 'Keep tearing along the top' : 'Tear the strip along the top, or press the button' }), _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: tearOpen, disabled: open, "data-testid": "game-action", children: "Tear it open" })] }));
}
