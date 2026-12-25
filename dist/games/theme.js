'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext } from 'react';
const Ctx = createContext(null);
export function GameTheme({ value, children }) { return _jsx(Ctx.Provider, { value: value, children: children }); }
export function useGameTheme() {
    const t = useContext(Ctx);
    if (!t)
        throw new Error('A game needs <GameTheme> around it.');
    return t;
}
