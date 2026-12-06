'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useRef, useState } from 'react';
import { deck, handValue, settle } from "./play.js";
import { useGameTheme } from "./theme.js";
// Quick blackjack: one hand against the dealer (dealer draws to 17). The prize does not depend on the hand: win or
// lose, the visitor gets the prize the database drew.
const SUITS = ['♠', '♥', '♦', '♣'];
const RANK = (c) => (c === 1 ? 'A' : c === 11 ? 'J' : c === 12 ? 'Q' : c === 13 ? 'K' : String(c));
const NAME = (c) => (c === 1 ? 'ace' : c === 11 ? 'jack' : c === 12 ? 'queen' : c === 13 ? 'king' : String(c));
const WORDS = { blackjack: 'Blackjack! You beat the dealer.', win: 'You beat the dealer.', push: 'A tie with the dealer.', lose: 'The dealer wins this one.', bust: 'Over 21. The dealer wins this one.' };
function Card({ c, i, down }) {
    const t = useGameTheme();
    const p = t.p;
    const suit = SUITS[(c + i) % 4];
    return down ? _jsx("span", { className: `${p}-card is-down`, role: "img", "aria-label": "A card face down" })
        : _jsxs("span", { className: `${p}-card${suit === '♥' || suit === '♦' ? ' is-red' : ''}`, role: "img", "aria-label": NAME(c), children: [RANK(c), suit] });
}
export default function Blackjack({ prize, onReveal }) {
    const t = useGameTheme();
    const p = t.p;
    const cards = useMemo(() => deck(Math.random), []);
    const next = useRef(4);
    const draw = () => cards[next.current++ % 52];
    const [player, setPlayer] = useState(() => [cards[0], cards[2]]);
    const [dealer, setDealer] = useState(() => [cards[1], cards[3]]);
    const [result, setResult] = useState(null);
    function finish(hand) {
        const s = settle(hand, dealer, draw);
        setDealer(s.dealer);
        setResult(s.result);
    }
    function hit() {
        const h = [...player, draw()];
        setPlayer(h);
        if (handValue(h) >= 21)
            finish(h);
    }
    const pv = handValue(player);
    return (_jsxs("div", { className: `${p}-stage`, children: [_jsxs("div", { className: `${p}-table`, children: [_jsxs("div", { className: `${p}-hand`, children: [_jsxs("span", { className: `${p}-hand__label`, children: ["Dealer", result ? `: ${handValue(dealer)}` : ''] }), _jsx("div", { className: `${p}-cards`, children: dealer.map((c, i) => _jsx(Card, { c: c, i: i + 1, down: !result && i === 1 }, i)) })] }), _jsxs("div", { className: `${p}-hand`, children: [_jsxs("span", { className: `${p}-hand__label`, children: ["You: ", pv] }), _jsx("div", { className: `${p}-cards`, children: player.map((c, i) => _jsx(Card, { c: c, i: i }, i)) })] })] }), _jsx("p", { className: `${p}-live`, "aria-live": "polite", children: result ? _jsxs(_Fragment, { children: [WORDS[result], " You still win ", _jsx("b", { children: prize.label }), "."] }) : `You have ${pv}. Hit for another card or stand.` }), !result ? _jsxs("div", { className: `${p}-row`, children: [_jsx("button", { type: "button", className: t.ghost, onClick: hit, "data-testid": "game-hit", children: "Hit" }), _jsx("button", { type: "button", className: t.primary, onClick: () => finish(player), "data-testid": "game-action", children: "Stand" })] }) : _jsx("button", { type: "button", className: `${t.primary} ${p}-play`, onClick: onReveal, "data-testid": "game-next", children: "Claim your prize" })] }));
}
