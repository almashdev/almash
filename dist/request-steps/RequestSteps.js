'use client';
import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
const nameOf = (el) => (el.labels?.[0]?.querySelector(':scope > span')?.textContent || el.labels?.[0]?.textContent || el.getAttribute('aria-label') || el.name).replace(/\s+/g, ' ').trim();
export function RequestSteps({ steps, next = 'Continue', back = 'Back', nextClass = 'btn btn--primary', backClass = 'btn btn--ghost ghost' }) {
    const [at, setAt] = useState(0), [missing, setMissing] = useState([]);
    const root = useRef(null), moved = useRef(false), last = at >= steps.length - 1;
    const go = (n) => { moved.current = true; setMissing([]); setAt(n); };
    const forward = useCallback(() => {
        // validity is read without firing "invalid", so the form's own list does not name fields of the steps still to come
        const bad = [...(root.current?.querySelectorAll(`[data-rqs-step="${at}"] :is(input, select, textarea)`) ?? [])].filter((el) => !el.validity.valid);
        setMissing([...new Set(bad.map(nameOf))]);
        if (bad.length) {
            bad[0].focus();
            return;
        }
        moved.current = true;
        setAt(at + 1);
    }, [at]);
    useEffect(() => {
        const form = root.current?.closest('form');
        if (!form)
            return;
        form.dataset.rqs = last ? 'last' : 'mid';
        // before the last step, Enter and any submit go one step on and send nothing
        const key = (e) => { if (!last && e.key === 'Enter' && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            forward();
        } };
        const submit = (e) => { if (!last) {
            e.preventDefault();
            e.stopImmediatePropagation();
            forward();
        } };
        // the browser cannot point at a field of a hidden step: show that step
        const invalid = (e) => {
            const step = e.target.closest('[data-rqs-step]');
            if (step?.hidden) {
                moved.current = true;
                setAt(Number(step.dataset.rqsStep));
            }
        };
        form.addEventListener('keydown', key);
        form.addEventListener('submit', submit);
        form.addEventListener('invalid', invalid, true);
        return () => { form.removeEventListener('keydown', key); form.removeEventListener('submit', submit); form.removeEventListener('invalid', invalid, true); };
    }, [last, forward]);
    useEffect(() => {
        if (!moved.current)
            return;
        root.current?.querySelector(`[data-rqs-step="${at}"] > h3`)?.focus({ preventScroll: true });
        if ((root.current?.getBoundingClientRect().top ?? 0) < 0)
            root.current?.scrollIntoView({ block: 'start' });
    }, [at]);
    return (_jsxs("div", { className: "rqs", ref: root, children: [_jsxs("p", { className: "rqs-at", children: ["Step ", at + 1, " of ", steps.length] }), _jsx("div", { className: "rqs-bar", "aria-hidden": "true", children: steps.map((s, i) => _jsx("span", { "data-on": i <= at || undefined }, s.title)) }), steps.map((s, i) => _jsxs("div", { className: "rqs-step", "data-rqs-step": i, hidden: i !== at, children: [_jsx("h3", { tabIndex: -1, children: s.title }), s.body] }, s.title)), missing.length ? _jsxs("div", { className: "rqs-missing", role: "alert", children: [_jsx("strong", { children: "Still needed:" }), " ", missing.join(', ')] }) : null, steps.length > 1 ? _jsxs("div", { className: "rqs-nav", children: [at > 0 ? _jsx("button", { type: "button", className: backClass, onClick: () => go(at - 1), children: back }) : null, last ? null : _jsx("button", { type: "button", className: nextClass, onClick: forward, children: next })] }) : null] }));
}
