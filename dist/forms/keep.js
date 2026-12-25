'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { cleanKept, keepable, mergeKept, neverKept, pruneKept, readKept, same, writeKept } from "./keep-rules.js";
// What a visitor typed in a public form stays in their own browser for a day: a refresh or a visit to another page does not
// lose it, a sent form clears it (REQ-112, reference platform REQ-1287). Never kept: see neverKept in keep-rules.ts.
// Two ways, by how the form is written:
//   <form ...><KeepForm name="contact" /> ... </form>    any form with named fields, plain or controlled; forgetKept('contact') once sent
//   const [f, setF, drop] = useKept('request', {...});   a form that holds its answers (and its step) in state; drop() once sent
/** Forget a kept form: call it when the form was sent. */
export function forgetKept(name) {
    writeKept(name, {});
    if (typeof window !== 'undefined')
        window.dispatchEvent(new CustomEvent('kit:forget-kept', { detail: name }));
}
/** useState that survives a refresh. The first render is always `initial`, so the server's HTML matches; what was kept is put
 *  back right after. `skip` names top level fields to leave out besides the ones that are never kept. */
export function useKept(name, initial, skip = []) {
    const base = useRef(initial), [v, setV] = useState(initial), dirty = useRef(false), skipped = skip.join();
    const clean = useCallback((x) => {
        const c = cleanKept(x);
        return c && typeof c === 'object' && !Array.isArray(c) ? Object.fromEntries(Object.entries(c).filter(([k]) => !skipped.split(',').includes(k))) : c;
    }, [skipped]);
    useEffect(() => {
        pruneKept();
        const k = readKept(name)?.f['*'];
        if (k && !dirty.current)
            setV((now) => (same(now, base.current) ? mergeKept(now, k) : now));
    }, [name]);
    useEffect(() => {
        if (!dirty.current)
            return;
        const now = clean(v), b = clean(base.current);
        writeKept(name, keepable(v) && !same(now, b) ? { '*': { v: now, b } } : {});
    }, [name, v, clean]);
    const set = useCallback((x) => { dirty.current = true; setV(x); }, []);
    const drop = useCallback(() => { dirty.current = false; forgetKept(name); }, [name]);
    return [v, set, drop];
}
const ticks = (el) => el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio');
const keyOf = (el) => { const n = el.name || el.id; return ticks(el) ? `${n}=${el.value}` : n; };
const valueOf = (el) => (ticks(el) ? el.checked : el instanceof HTMLSelectElement && el.multiple ? [...el.selectedOptions].map((o) => o.value) : el.value);
/** What the page itself put in a field (a select has no reliable mark for it, so its value when first seen). */
const startOf = (el) => (ticks(el) ? el.defaultChecked : el instanceof HTMLSelectElement ? valueOf(el) : el.defaultValue);
const controls = (form) => [...form.elements].filter((el) => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) && !!(el.name || el.id)
    && !neverKept({ name: el.name, id: el.id, type: el.type, autocomplete: el.autocomplete }) && !el.disabled
    // a trap for robots is out of a person's reach: hidden from readers, or skipped by the Tab key
    && el.tabIndex >= 0 && !el.closest('[aria-hidden="true"], [data-keep="off"]'));
/** Put a value in as if it had been typed, so a field React controls takes it too. False when the field cannot hold it yet. */
function put(el, v) {
    if (ticks(el)) {
        if (el.checked !== v)
            el.click();
        return el.checked === v;
    }
    if (el instanceof HTMLSelectElement && el.multiple) {
        for (const o of el.options)
            o.selected = Array.isArray(v) && v.includes(o.value);
    }
    else {
        if (el instanceof HTMLSelectElement && ![...el.options].some((o) => o.value === v))
            return false;
        const proto = el instanceof HTMLSelectElement ? HTMLSelectElement : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, String(v));
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return same(valueOf(el), v);
}
/** Drop it inside a <form>: its named fields are kept as they are typed and put back after a refresh, also fields that appear
 *  later (a next step, a list that loads). `name` is the form's own name on this site; `data-keep="off"` leaves a field out. */
export function KeepForm({ name }) {
    const at = useRef(null);
    useEffect(() => {
        const form = at.current?.closest('form');
        if (!form)
            return;
        pruneKept();
        // what the page itself put in each field: only a change from it is kept
        const start = new Map();
        let kept = readKept(name)?.f ?? {}, wait = { ...kept }, putting = false;
        const fill = () => {
            for (const el of controls(form)) {
                const k = keyOf(el);
                // typed before this ran: that is newer than what was kept
                if (!start.has(k)) {
                    start.set(k, startOf(el));
                    if (!same(valueOf(el), start.get(k)))
                        delete wait[k];
                }
                const w = wait[k];
                if (!w || putting)
                    continue;
                // the page starts this field with something else than when it was typed: the page wins
                if (!same(start.get(k), w.b)) {
                    delete wait[k];
                    continue;
                }
                putting = true;
                if (put(el, w.v))
                    delete wait[k];
                putting = false;
            }
        };
        const save = (e) => {
            const el = e.target;
            if (putting || !controls(form).includes(el))
                return;
            // a radio also changes the ones beside it
            for (const c of ticks(el) && el.type === 'radio' ? controls(form).filter((x) => ticks(x) && x.name === el.name) : [el]) {
                const k = keyOf(c), v = valueOf(c), b = start.has(k) ? start.get(k) : '';
                delete wait[k];
                if (same(v, b) || !keepable(v))
                    delete kept[k];
                else
                    kept[k] = { v, b };
            }
            writeKept(name, kept);
        };
        // React empties a form after its action answers, also when the answer is a refusal: what was typed goes back in
        const back = () => { if (!form.querySelector('[type="reset"]'))
            setTimeout(() => { wait = { ...kept }; fill(); }, 0); };
        const forget = (e) => { if (e.detail === name) {
            kept = {};
            wait = {};
        } };
        fill();
        // a field of a later step, or a list whose choices load after the page
        const seen = new MutationObserver(fill);
        seen.observe(form, { childList: true, subtree: true });
        form.addEventListener('input', save);
        form.addEventListener('change', save);
        form.addEventListener('reset', back);
        window.addEventListener('kit:forget-kept', forget);
        return () => { seen.disconnect(); form.removeEventListener('input', save); form.removeEventListener('change', save); form.removeEventListener('reset', back); window.removeEventListener('kit:forget-kept', forget); };
    }, [name]);
    return _jsx("span", { ref: at, hidden: true });
}
