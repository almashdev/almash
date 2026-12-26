'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { lazy, Suspense } from 'react';
import { MuteButton, buzz, confetti, play as sfx } from "../fx/index.js";
import { GameTheme } from "./theme.js";
export const GAME_LOADERS = {
    wheel: () => import("./Wheel.js"), doors: () => import("./Doors.js"), scratch: () => import("./Scratch.js"), blackjack: () => import("./Blackjack.js"),
    cups: () => import("./Cups.js"), plinko: () => import("./Plinko.js"), pack: () => import("./Pack.js"), coin: () => import("./Coin.js"),
    dice: () => import("./Dice.js"), slots: () => import("./Slots.js"), drop: () => import("./Drop.js"), mystery: () => import("./Mystery.js"), jar: () => import("./Jar.js")
};
const cache = new Map();
/** The lazy component for a game (the brand's own one when given). */
export function gameComponent(kind, own) {
    const load = own?.[kind] ?? GAME_LOADERS[kind];
    let c = cache.get(load);
    if (!c) {
        c = lazy(load);
        cache.set(load, c);
    }
    return c;
}
export function GameStage({ kind, theme, colours, own, onReveal, ...p }) {
    const Game = gameComponent(kind, own);
    const win = () => { sfx('reveal'); buzz(24); confetti({ colors: colours, count: 80, y: 0.55 }); onReveal(); };
    return (_jsx(GameTheme, { value: theme, children: _jsxs("div", { className: "fxg", onClickCapture: (e) => { if (e.target.closest('[data-testid^="game-"]')) {
                sfx('tap');
                buzz(8);
            } }, children: [_jsx(MuteButton, { className: "fxg__mute" }), _jsx(Suspense, { fallback: _jsx("div", { className: `${theme.p}-stage`, "aria-busy": "true" }), children: _jsx(Game, { ...p, onReveal: win }) })] }) }));
}
