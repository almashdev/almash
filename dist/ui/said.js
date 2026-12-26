'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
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
    const router = useRouter(), sp = useSearchParams(), path = usePathname(), q = sp.toString(), names = params.join(',');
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
        // Through the router, never history.replaceState: while the page's data is still on its way, Next cannot match an address changed behind its
        // back, loads the whole page anew, and the answer is gone. This also reads the page again: a second save to the same address can arrive
        // with the page as it was after the first.
        router.replace(`${path}${next.size ? `?${next}` : ''}${window.location.hash}`, { scroll: false });
    }, [text, q, path, names, router]);
    return fitsPill(text) ? null : _jsx("p", { role: "status", className: className, children: text });
}
