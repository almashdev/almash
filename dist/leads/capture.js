'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { known, marked, mayCapture, post, setupLeads } from "./client.js";
import { FIELDS, contactFrom, reachable } from "./model.js";
/** Once, in the public layout, before the pages: the brand's options for every form and box below it. */
export function LeadsSetup(o) { setupLeads(o); return null; }
const waiting = new Map();
// one call at a time, in order: a save on its way can never arrive after "sent"
// (a browser with no mark typed nothing here, and gets none for "sent" or "forget")
let line = Promise.resolve();
const queue = (body) => (line = line.then(() => (body.op === 'typed' || body.op === 'look' || marked() ? post(body) : undefined)).catch(() => undefined));
// sent forms: what the page still says about them (a field that loses the focus as the form goes away) is not saved again
const sent = new Set();
/** The form was sent: what was kept of it is closed, so nobody follows up on it. */
export function captureSent(form) {
    clearTimeout(waiting.get(form));
    waiting.delete(form);
    sent.add(form);
    void queue({ op: 'sent', form }); // it carries no contact, so it goes out whatever the visitor chose
}
/** The visitor chose only what is needed after typing: what this browser did not send is deleted. */
export function forgetUnsent() {
    waiting.forEach((t) => clearTimeout(t));
    waiting.clear();
    void queue({ op: 'forget' });
}
/** Drop it inside a <form>. A name, an email address or a phone number is saved when the person leaves the field and it is
 *  complete; nothing else that is typed is ever sent. `about` is the page the form is about. `started`: a form with no contact
 *  fields says that it was started, and the server adds the contact when it knows the person (signed in, or gave a number here).
 *  Call captureSent(form) when the form went through. */
export function CaptureForm({ form, about, fields = FIELDS, started = false }) {
    const at = useRef(null), names = JSON.stringify(fields);
    useEffect(() => {
        const el = at.current?.closest('form');
        if (!el)
            return;
        let last = '';
        const save = (now = false) => {
            if (sent.has(form))
                return;
            const c = contactFrom((k) => { const x = el.elements.namedItem(k); return x instanceof HTMLInputElement ? x.value : ''; }, JSON.parse(names));
            const key = JSON.stringify(c);
            if ((!started && !reachable(c)) || key === last || !mayCapture())
                return;
            clearTimeout(waiting.get(form));
            const go = () => { waiting.delete(form); last = key; void queue({ op: 'typed', form, about: about ?? null, ...c }); };
            if (now)
                go();
            else
                waiting.set(form, setTimeout(go, 600));
        };
        // `input` never saves by itself: a person who is still typing has not left the field
        const left = (e) => { if (e.target instanceof HTMLElement && 'name' in e.target && (started || Object.values(JSON.parse(names)).flat().includes(e.target.name)))
            save(); };
        const again = () => { sent.delete(form); }; // typing again: a new one
        const gone = () => { if (document.visibilityState === 'hidden' && waiting.has(form))
            save(true); };
        el.addEventListener('input', again);
        el.addEventListener('change', left);
        if (!started)
            el.addEventListener('focusout', left);
        document.addEventListener('visibilitychange', gone);
        return () => { el.removeEventListener('input', again); el.removeEventListener('change', left); el.removeEventListener('focusout', left); document.removeEventListener('visibilitychange', gone); };
    }, [form, about, names, started]);
    return _jsx("span", { ref: at, hidden: true, "data-capture": form });
}
/** Drop it on the page of one item. After `seconds` of the page being on screen, a person we can already reach (signed in, or
 *  who left a contact in this browser) becomes a lead (kit supplier-leads). Nobody else is counted. */
export function LookWatch({ about, seconds = 90 }) {
    useEffect(() => {
        let left = seconds * 1000, since = 0, timer, done = false;
        const stop = () => { if (timer !== undefined) {
            clearTimeout(timer);
            timer = undefined;
            left -= Date.now() - since;
        } };
        const look = async () => { done = true; if (mayCapture() && (marked() || (await known())))
            void queue({ op: 'look', about }); };
        const start = () => { if (!done && timer === undefined && document.visibilityState === 'visible') {
            since = Date.now();
            timer = setTimeout(() => void look(), Math.max(0, left));
        } };
        const seen = () => (document.visibilityState === 'visible' ? start() : stop());
        start();
        document.addEventListener('visibilitychange', seen);
        return () => { stop(); document.removeEventListener('visibilitychange', seen); };
    }, [about, seconds]);
    return null;
}
