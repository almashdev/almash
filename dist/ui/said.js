'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { fitsPill } from "./fits-pill.js";
import { showPill } from "./pill.js";
// The confirmation after an action, in the one notification pill (Almash REQ-095). A brand's form component renders
// <Said text={state.message} at={state} /> where it used to print "Saved." beside the button. A page that comes back
// from a server action with ?ok=1 renders <SaidOnce text="Saved." params={['ok']} />. An answer too long to read in a
// few seconds (a next step, a reference) stays on the page, and so does one a person copies (./fits-pill.ts). Refusals
// always stay on the page beside the form.
/** `at` is the answer this text came with: a new answer with the same words shows again. */
export function Said({ text, at, className }) {
    useEffect(() => { if (text && fitsPill(text))
        showPill({ message: text }); }, [text, at]);
    return text && !fitsPill(text) ? _jsx("p", { role: "status", className: className, children: text }) : null;
}
/** Shows once per arrival, then takes its parameters out of the address so a reload or a live refresh stays quiet. */
export function SaidOnce({ text, params, className }) {
    const sp = useSearchParams(), path = usePathname(), q = sp.toString(), names = params.join(',');
    useEffect(() => {
        if (!fitsPill(text))
            return;
        const next = new URLSearchParams(q);
        const had = names.split(',').filter((n) => next.has(n));
        if (!had.length)
            return;
        showPill({ message: text });
        for (const n of had)
            next.delete(n);
        // null, not the current state: Next reads the new address only from a state that is not its own, and would otherwise
        // keep ?ok=1, so the next save to the same address would say nothing.
        window.history.replaceState(null, '', `${path}${next.size ? `?${next}` : ''}${window.location.hash}`);
    }, [text, q, path, names]);
    return fitsPill(text) ? null : _jsx("p", { role: "status", className: className, children: text });
}
