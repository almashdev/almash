'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useDoor } from "./door.js";
import { toast as adminToast } from "./toast.js";
const pad = (n) => String(n).padStart(2, '0');
export function toLocalInput(iso) {
    if (typeof iso !== 'string' || !iso)
        return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return '';
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function initial(f) {
    const v = f.value;
    if (f.type === 'bool')
        return Boolean(v);
    if (v === null || v === undefined)
        return '';
    if (f.type === 'money')
        return (Number(v) / 100).toFixed(2);
    if (f.type === 'percent')
        return String(Number(v) / 100);
    if (f.type === 'datetime')
        return toLocalInput(v);
    if (f.type === 'date')
        return String(v).slice(0, 10);
    if (f.type === 'json')
        return typeof v === 'string' ? v : JSON.stringify(v, null, 2);
    if (f.type === 'list')
        return Array.isArray(v) ? v.join(', ') : String(v);
    return String(v);
}
export function convert(f, raw) {
    if (f.type === 'bool')
        return { v: Boolean(raw) };
    const s = String(raw ?? '').trim();
    if (!s)
        return f.required ? { err: 'Required.' } : { v: null };
    switch (f.type) {
        case 'money': {
            const n = Number(s.replace(/[$,\s]/g, ''));
            return Number.isFinite(n) ? { v: Math.round(n * 100) } : { err: 'Enter an amount.' };
        }
        case 'percent': {
            const n = Number(s.replace('%', ''));
            return Number.isFinite(n) ? { v: Math.round(n * 100) } : { err: 'Enter a percentage.' };
        }
        case 'number': {
            const n = Number(s);
            if (!Number.isFinite(n))
                return { err: 'Enter a number.' };
            if (f.min !== undefined && n < f.min)
                return { err: `At least ${f.min}.` };
            if (f.max !== undefined && n > f.max)
                return { err: `At most ${f.max}.` };
            return { v: n };
        }
        case 'datetime': {
            const d = new Date(s);
            return Number.isNaN(d.getTime()) ? { err: 'Enter a date and time.' } : { v: d.toISOString() };
        }
        case 'json': try {
            return { v: JSON.parse(s) };
        }
        catch {
            return { err: 'Not valid JSON.' };
        }
        case 'list': return { v: s.split(',').map((x) => x.trim()).filter(Boolean) };
        default: return { v: s };
    }
}
function tip(f) {
    return f.info ? _jsx("span", { className: "infotip", title: f.info, role: "note", "aria-label": f.info, children: "i" }) : null;
}
export function FieldInput({ f, value, set, err, idp, fill, renderInput }) {
    const id = `${idp}-${f.name}`;
    const desc = [err ? `${id}-err` : '', f.hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
    if (f.type === 'bool') {
        return (_jsxs("div", { className: `field adm-field${f.wide ? ' adm-field--wide' : ''}`, children: [_jsxs("span", { className: "label-line", children: [_jsxs("label", { className: "check", htmlFor: id, children: [_jsx("input", { id: id, type: "checkbox", checked: Boolean(value), onChange: (e) => set(e.target.checked), "aria-describedby": desc }), " ", _jsx("span", { children: f.label })] }), tip(f)] }), f.hint && _jsx("p", { className: "hint", id: `${id}-hint`, children: f.hint })] }));
    }
    const common = { id, value: String(value), 'aria-invalid': err ? true : undefined, 'aria-describedby': desc, required: f.required, placeholder: f.placeholder };
    return (_jsxs("div", { className: `field adm-field${err ? ' has-error' : ''}${f.wide || f.type === 'textarea' || f.type === 'json' ? ' adm-field--wide' : ''}`, children: [_jsxs("span", { className: "label-line", children: [_jsxs("label", { className: "label", htmlFor: id, children: [f.label, f.type === 'money' ? ' ($)' : f.type === 'percent' ? ' (%)' : ''] }), tip(f)] }), renderInput?.(f, { id, value: String(value), set: (v) => set(v), invalid: !!err, describedBy: desc }) ?? (f.type === 'select' ? (_jsxs("select", { className: "select", ...common, onChange: (e) => set(e.target.value), children: [!f.required && _jsx("option", { value: "", children: "None" }), f.options?.map(([v, l]) => _jsx("option", { value: v, children: l }, v))] })) : f.type === 'textarea' || f.type === 'json' ? (_jsx("textarea", { className: `input adm-textarea${f.type === 'json' ? ' pt-mono' : ''}`, rows: f.type === 'json' ? 6 : 3, ...common, onChange: (e) => set(e.target.value) })) : (_jsx("input", { className: "input", ...common, onChange: (e) => set(e.target.value), type: f.type === 'date' ? 'date' : f.type === 'datetime' ? 'datetime-local' : f.type === 'email' ? 'email' : f.type === 'tel' ? 'tel' : 'text', inputMode: f.type === 'money' || f.type === 'percent' ? 'decimal' : f.type === 'number' ? 'numeric' : undefined }))), f.hint && _jsx("p", { className: "hint", id: `${id}-hint`, children: f.hint }), err && _jsx("p", { className: "error", role: "alert", id: `${id}-err`, children: err })] }));
}
function useForm(fields) {
    const [vals, setVals] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial(f)])));
    const [errs, setErrs] = useState({});
    const collect = () => {
        const out = {};
        const e = {};
        for (const f of fields) {
            const r = convert(f, vals[f.name] ?? '');
            if (r.err)
                e[f.name] = r.err;
            else
                out[f.name] = r.v;
        }
        setErrs(e);
        return Object.keys(e).length ? null : out;
    };
    return { vals, setVals, errs, setErrs, collect };
}
const fill = (tpl, data) => tpl.replace(/\{(\w+)\}/g, (_, k) => encodeURIComponent(String(data?.[k] ?? '')));
/** Tells the page's "Stuck?" help that an action worked or was refused. */
export const signal = (ok) => { try {
    window.dispatchEvent(new Event(ok ? 'almash:progress' : 'almash:error'));
}
catch { /* not in a browser */ } };
/** A button that runs one action, optionally after a dialog with fields or a confirmation. */
export function Act({ action, payload = {}, fields = [], label, confirm, variant = 'ghost', title, go, done = 'Done.', refresh = [], nest, testId, disabled, disabledHint, inline, submitLabel, ops }) {
    const door = useDoor();
    const adminAct = ops && door.ops ? door.ops : door.act;
    const router = useRouter();
    const idp = useId().replace(/:/g, '');
    const [pending, start] = useTransition();
    const [res, setRes] = useState(null);
    const dlg = useRef(null);
    const f = useForm(fields);
    const names = fields.map((x) => x.name);
    const needsDialog = !inline && (fields.length > 0 || !!confirm);
    const run = () => {
        const vals = f.collect();
        if (!vals) {
            signal(false);
            return;
        }
        const body = nest ? { ...payload, [nest]: vals } : { ...payload, ...vals };
        start(async () => {
            const r = (await adminAct(action, body, refresh));
            setRes(r);
            if (!r.ok && r.fieldErrors)
                f.setErrs(r.fieldErrors);
            signal(r.ok);
            if (r.ok) {
                dlg.current?.close();
                // a dialog or a one-press button says what happened in a toast (the inline form shows its own line)
                if (!inline && !go && done)
                    adminToast(done);
                // staying on the same page (a tab, a section) keeps the scroll position; only a new page starts at the top
                if (go) {
                    const to = fill(go, r.data);
                    router.push(to, { scroll: new URL(to, window.location.href).pathname !== window.location.pathname });
                }
                else
                    router.refresh();
            }
        });
    };
    const cls = `btn btn--sm ${variant === 'primary' ? 'btn--primary' : variant === 'danger' ? 'btn--primary adm-btn--danger' : variant === 'quiet' ? 'btn--quiet' : 'btn--ghost'}`;
    const form = (_jsxs("form", { className: "adm-form", noValidate: true, onSubmit: (e) => { e.preventDefault(); run(); }, "data-testid": testId ? `${testId}-form` : undefined, children: [confirm && _jsx("p", { className: "small", children: confirm }), fields.length > 0 && _jsx("div", { className: "adm-fields", children: fields.map((x) => _jsx(FieldInput, { f: { ...x, siblings: names }, idp: idp, value: f.vals[x.name] ?? '', set: (v) => f.setVals((s) => ({ ...s, [x.name]: v })), err: f.errs[x.name], fill: (patch) => f.setVals((s) => ({ ...s, ...patch })) }, x.name)) }), res && !res.ok && _jsx("p", { className: "alert alert--error", role: "alert", children: _jsx("span", { children: res.message }) }), _jsxs("div", { className: "row", children: [_jsx("button", { className: `btn btn--sm ${variant === 'danger' ? 'btn--primary adm-btn--danger' : 'btn--primary'}`, type: "submit", disabled: pending || disabled, title: pending ? 'One moment: this is still working.' : disabled ? disabledHint ?? 'Not available yet.' : undefined, "data-testid": testId ? `${testId}-submit` : undefined, children: pending ? 'Working' : submitLabel ?? label }), needsDialog && _jsx("button", { className: "btn btn--ghost btn--sm", type: "button", onClick: () => dlg.current?.close(), children: "Cancel" })] })] }));
    if (inline)
        return _jsxs("div", { className: "adm-inline", children: [form, res?.ok && done ? _jsx("p", { className: "small", role: "status", children: done }) : null] });
    return (_jsxs(_Fragment, { children: [_jsx("button", { className: cls, type: "button", disabled: pending || disabled, title: pending ? 'One moment: this is still working.' : disabled ? disabledHint ?? 'Not available yet.' : undefined, "data-testid": testId, "aria-haspopup": needsDialog ? 'dialog' : undefined, onClick: () => { setRes(null); if (needsDialog)
                    dlg.current?.showModal();
                else
                    run(); }, children: pending ? 'Working' : label }), !needsDialog && res && !res.ok && _jsx("span", { className: "adm-err", role: "alert", children: res.message }), needsDialog && (_jsxs("dialog", { ref: dlg, className: "adm-dialog", "aria-labelledby": `${idp}-t`, onClose: () => setRes(null), children: [_jsx("h2", { className: "d4", id: `${idp}-t`, children: title ?? label }), form] }))] }));
}
/** A settings row: add or change, through the door's allow-listed save. */
export function SaveForm({ table, rowKey, fields, label = 'Save', extra, testId, done = 'Saved.', compact }) {
    const door = useDoor();
    const router = useRouter();
    const idp = useId().replace(/:/g, '');
    const [pending, start] = useTransition();
    const [res, setRes] = useState(null);
    const f = useForm(fields);
    const [dirty, setDirty] = useState(false);
    useEffect(() => { if (res?.ok) {
        const t = setTimeout(() => setRes(null), 4000);
        return () => clearTimeout(t);
    } }, [res]);
    return (_jsxs("form", { className: `adm-form${compact ? ' adm-form--compact' : ''}`, noValidate: true, "data-testid": testId, onSubmit: (e) => {
            e.preventDefault();
            const vals = f.collect();
            if (!vals) {
                signal(false);
                return;
            }
            // only what changed on an existing row; everything on a new one
            const send = rowKey ? Object.fromEntries(Object.entries(vals).filter(([k]) => { const x = fields.find((y) => y.name === k); return convert(x, initial(x)).v !== vals[k] && JSON.stringify(convert(x, initial(x)).v) !== JSON.stringify(vals[k]); })) : vals;
            if (rowKey && !Object.keys(send).length) {
                setRes({ ok: false, message: 'Nothing changed.' });
                return;
            }
            start(async () => { const r = (await door.save(table, send, rowKey ?? null, extra)); setRes(r); signal(r.ok); if (r.ok) {
                setDirty(false);
                router.refresh();
            } });
        }, children: [_jsx("div", { className: "adm-fields", children: fields.map((x) => _jsx(FieldInput, { f: { ...x, siblings: fields.map((y) => y.name) }, idp: idp, value: f.vals[x.name] ?? '', set: (v) => { setDirty(true); f.setVals((s) => ({ ...s, [x.name]: v })); }, err: f.errs[x.name], fill: (patch) => { setDirty(true); f.setVals((s) => ({ ...s, ...patch })); } }, x.name)) }), res && !res.ok && _jsx("p", { className: "alert alert--error", role: "alert", children: _jsx("span", { children: res.message }) }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "btn btn--primary btn--sm", type: "submit", disabled: pending, title: pending ? 'One moment: this is still working.' : undefined, "data-testid": testId ? `${testId}-save` : undefined, children: pending ? 'Saving' : label }), res?.ok && _jsx("span", { className: "small", role: "status", children: done }), dirty && !res && _jsx("span", { className: "small muted", children: "Unsaved changes" })] })] }));
}
