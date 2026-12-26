'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext } from 'react';
const missing = async () => ({ ok: false, message: 'This screen is not connected to the server yet.' });
const Ctx = createContext({ kind: 'admin', act: missing, save: missing, base: '/admin' });
export function DoorProvider({ actions, children }) {
    return _jsx(Ctx.Provider, { value: actions, children: children });
}
export function useDoor() {
    return useContext(Ctx);
}
