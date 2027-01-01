'use client';
import { jsx as _jsx } from "react/jsx-runtime";
// Watches the email input with this id and, while it holds an Apple Hide My Email address, says that our emails may not
// arrive (kit 0.40.0, REQ-103). Put it right under the field. A notice, not a block.
import { useEffect, useState } from 'react';
import { APPLE_RELAY_NOTE, isAppleRelay } from "./apple-relay.js";
export function AppleRelayNote({ inputId, className = 'hint' }) {
    const [on, setOn] = useState(false);
    useEffect(() => {
        const el = document.getElementById(inputId);
        if (!el)
            return;
        const check = () => setOn(isAppleRelay(el.value));
        check();
        el.addEventListener('input', check);
        return () => el.removeEventListener('input', check);
    }, [inputId]);
    return on ? _jsx("p", { className: className, role: "status", "data-testid": `${inputId}-relay`, children: APPLE_RELAY_NOTE }) : null;
}
