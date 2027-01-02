'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useTransition } from 'react';
import Link from "../ui/Link.js";
import { CUSTOMER_BUTTON } from "./aside.js";
/** One press passes the email on. After a yes the button is gone, so nobody presses twice; the database refuses a second time too. */
export function CustomerButton({ id, customer, className, note }) {
    const [said, setSaid] = useState(null), [busy, go] = useTransition();
    const press = () => go(async () => setSaid(await customer(id).catch(() => ({ ok: false, message: 'That did not work. Check your connection and press again.' }))));
    if (said?.ok)
        return _jsxs("p", { role: "status", className: note, children: ["It is a lead now and gets our usual answer.", said.url ? _jsxs(_Fragment, { children: [" ", _jsx(Link, { href: said.url, prefetch: false, children: "Open" })] }) : null] });
    return _jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: className, disabled: busy, onClick: press, children: busy ? 'One moment' : CUSTOMER_BUTTON }), said ? _jsx("p", { role: "alert", className: note, children: said.message ?? 'That did not work. Try again.' }) : null] });
}
