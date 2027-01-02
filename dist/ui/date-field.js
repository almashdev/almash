'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
// The kit's date fields (REQ-159): swap `<input type="date">` for `<DateField>` and the form posts the same name and the same
// YYYY-MM-DD. Styles: "@almash/kit/ui/date-field.css". The calendar opens beside the field on a computer and as a sheet on a phone.
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FAR_FUTURE, FAR_PAST, MONTHS, WEEKDAYS, addDays, addMonths, allowed, clamp, longDay, pickRange, pretty, problem, sameDayIn, typedDay, weekday } from "./date-field-logic.js";
const PHONE = '(max-width: 43.99rem)';
const ICON = _jsx("svg", { viewBox: "0 0 20 20", "aria-hidden": "true", children: _jsx("path", { d: "M3 5.5h14v11H3zM3 9h14M6.5 3v4M13.5 3v4", fill: "none", stroke: "currentColor", strokeWidth: "1.6" }) });
const Arrow = ({ d }) => _jsx("svg", { viewBox: "0 0 20 20", "aria-hidden": "true", children: _jsx("path", { d: d, fill: "none", stroke: "currentColor", strokeWidth: "2" }) });
function usePhone() {
    const [phone, setPhone] = useState(false);
    useEffect(() => {
        const mq = window.matchMedia(PHONE);
        const set = () => setPhone(mq.matches);
        set();
        mq.addEventListener('change', set);
        return () => mq.removeEventListener('change', set);
    }, []);
    return phone;
}
function Calendar({ months, from, to, limits, onPick }) {
    const min = limits.min || FAR_PAST, max = limits.max || FAR_FUTURE;
    const [today] = useState(() => new Date().toLocaleDateString('en-CA'));
    const [focus, setFocus] = useState(() => clamp(from || today, min, max));
    const [view, setView] = useState(() => focus.slice(0, 7));
    const root = useRef(null);
    const move = useRef(false); // a key moved the day: put the keyboard on it after this render
    // the focused day is always in a month on screen
    const shown = focus.slice(0, 7) < view ? focus.slice(0, 7) : focus.slice(0, 7) > addMonths(view, months - 1) ? addMonths(focus.slice(0, 7), 1 - months) : view;
    useEffect(() => {
        if (!move.current)
            return;
        move.current = false;
        root.current?.querySelector(`[data-date="${focus}"]`)?.focus({ preventScroll: true });
    });
    const show = (wanted) => {
        const month = clamp(wanted, min.slice(0, 7), max.slice(0, 7));
        setView(month);
        setFocus(clamp(sameDayIn(focus, month), min, max));
    };
    const onKey = (e) => {
        const day = e.target.dataset.date;
        if (!day)
            return;
        const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday(day), End: 6 - weekday(day) };
        const page = e.key === 'PageDown' ? 1 : e.key === 'PageUp' ? -1 : 0;
        if (!page && !(e.key in steps))
            return;
        e.preventDefault();
        const next = clamp(page ? sameDayIn(day, addMonths(day.slice(0, 7), page * (e.shiftKey ? 12 : 1))) : addDays(day, steps[e.key]), min, max);
        move.current = true;
        setFocus(next);
    };
    const year = Number(shown.slice(0, 4));
    return (_jsxs("div", { className: "df-cal", ref: root, onKeyDown: onKey, children: [_jsxs("div", { className: "df-cal__head", children: [_jsx("button", { type: "button", className: "df-cal__step", "aria-label": "Previous month", disabled: shown <= min.slice(0, 7), onClick: () => show(addMonths(shown, -1)), children: _jsx(Arrow, { d: "M12.5 4l-6 6 6 6" }) }), _jsx("select", { "aria-label": "Month", value: shown.slice(5), onChange: (e) => show(`${year}-${e.target.value}`), children: MONTHS.map((m, i) => {
                            const n = String(i + 1).padStart(2, '0'), month = `${year}-${n}`;
                            return month < min.slice(0, 7) || month > max.slice(0, 7) ? null : _jsx("option", { value: n, children: m }, m);
                        }) }), _jsx("select", { "aria-label": "Year", value: year, onChange: (e) => show(`${e.target.value}-${shown.slice(5)}`), children: Array.from({ length: Number(max.slice(0, 4)) - Number(min.slice(0, 4)) + 1 }, (_, i) => Number(min.slice(0, 4)) + i).map((y) => _jsx("option", { value: y, children: y }, y)) }), _jsx("button", { type: "button", className: "df-cal__step", "aria-label": "Next month", disabled: addMonths(shown, months - 1) >= max.slice(0, 7), onClick: () => show(addMonths(shown, 1)), children: _jsx(Arrow, { d: "M7.5 4l6 6-6 6" }) })] }), _jsx("div", { className: "df-cal__months", children: Array.from({ length: months }, (_, i) => addMonths(shown, i)).map((month) => {
                    const first = `${month}-01`;
                    const cells = Array(weekday(first)).fill(null);
                    for (let d = first; d.startsWith(month); d = addDays(d, 1))
                        cells.push(d);
                    while (cells.length % 7)
                        cells.push(null);
                    const name = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
                    return (_jsxs("div", { children: [months === 2 && _jsx("div", { className: "df-cal__name", "aria-hidden": "true", children: name }), _jsxs("table", { role: "grid", "aria-label": name, children: [_jsx("thead", { children: _jsx("tr", { children: WEEKDAYS.map((d) => _jsx("th", { scope: "col", abbr: d, children: d.slice(0, 2) }, d)) }) }), _jsx("tbody", { children: Array.from({ length: cells.length / 7 }, (_, r) => (_jsx("tr", { children: cells.slice(r * 7, r * 7 + 7).map((day, c) => {
                                                if (!day)
                                                    return _jsx("td", {}, c);
                                                const off = !allowed(day, limits), start = day === from, end = day === to;
                                                const cls = ['df-cal__day', off && 'is-off', day === today && 'is-today', start && 'is-start', end && 'is-end', from && to && day > from && day < to && 'is-in'].filter(Boolean).join(' ');
                                                return (_jsx("td", { "aria-selected": start || end || (!!from && !!to && day > from && day < to), children: _jsx("button", { type: "button", className: cls, "data-date": day, tabIndex: day === focus ? 0 : -1, "aria-disabled": off || undefined, "aria-current": day === today ? 'date' : undefined, "aria-pressed": start || end, "aria-label": `${longDay(day)}${off ? ', not available' : ''}`, onClick: () => { setFocus(day); if (!off)
                                                            onPick(day); }, children: Number(day.slice(8)) }) }, c));
                                            }) }, r))) })] })] }, month));
                }) })] }));
}
/** One or two day fields that share one calendar. Each end is a visible text box (typed or picked) and a hidden box that holds
 *  the name and the YYYY-MM-DD. The hidden box is the one that changes, so `onChange`, form listeners and KeepForm see a real event. */
function Dates({ ends, max, disabledDates, onValues }) {
    const auto = useId();
    const range = ends.length === 2;
    const phone = usePhone();
    const [inner, setInner] = useState(() => ends.map((e) => e.defaultValue ?? ''));
    const values = ends.map((e, i) => e.value ?? inner[i]);
    const [typing, setTyping] = useState(() => ends.map(() => null));
    const [open, setOpen] = useState(null);
    const [said, setSaid] = useState('');
    const [host, setHost] = useState(null);
    const boxes = useRef([]);
    const held = useRef([]);
    const fields = useRef([]);
    const pop = useRef(null);
    const back = useRef(null);
    const grab = useRef(true);
    const batch = useRef(false); // several boxes are being written: report them once, after
    const [title, setTitle] = useState('');
    const limits = (i) => ({ min: ends[i].min || undefined, max, disabled: disabledDates });
    const setAt = (a, i, v) => a.map((x, j) => (j === i ? v : x));
    const write = (i, v) => {
        const el = held.current[i];
        if (!el || el.value === v)
            return;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const changed = (i, e) => {
        const v = e.target.value;
        setInner((a) => setAt(a, i, v));
        ends[i].onChange?.(e);
        if (!batch.current)
            onValues?.(setAt(values, i, v));
    };
    const writeAll = (next) => {
        batch.current = true;
        next.forEach((v, i) => { if (v !== values[i])
            write(i, v); });
        batch.current = false;
        if (next.some((v, i) => v !== values[i]))
            onValues?.(next);
    };
    // the field's own words, from its label (`label`, the brand's <label> around it or one pointing at it)
    const nameOf = (i) => {
        const own = fields.current[i]?.labels?.[0];
        const copy = own?.cloneNode(true);
        copy?.querySelectorAll('.df, .df-pop, select').forEach((x) => x.remove());
        return ends[i]['aria-label'] || copy?.textContent?.trim() || '';
    };
    // the browser's own "cannot send" message, for typed text and for a value the page set that is outside the limits
    useEffect(() => {
        ends.forEach((_, i) => fields.current[i]?.setCustomValidity(problem(typing[i], values[i], limits(i), i === 1 ? values[0] : '')));
        // a field wrapped in the brand's own <label> is named by its words, not by the calendar button's too
        ends.forEach((end, i) => {
            const el = fields.current[i], name = nameOf(i);
            if (!el || !name)
                return;
            el.parentElement?.querySelector('.df__open')?.setAttribute('aria-label', `Open calendar: ${name}`);
            if (el.closest('label') && !end['aria-labelledby'])
                el.setAttribute('aria-label', name);
        });
    });
    // a reset form goes back to what the page started with
    useEffect(() => {
        const form = held.current[0]?.form;
        if (!form)
            return;
        const reset = () => { setInner(ends.map((e) => e.defaultValue ?? '')); setTyping(ends.map(() => null)); };
        form.addEventListener('reset', reset);
        return () => form.removeEventListener('reset', reset);
    });
    const close = (focus = true) => { setOpen(null); setSaid(''); if (focus)
        back.current?.focus({ preventScroll: true }); };
    const show = (i, from, takeFocus) => {
        if (ends[i].disabled || ends[i].readOnly)
            return;
        back.current = from;
        grab.current = takeFocus;
        setSaid('');
        setTitle(nameOf(i));
        // inside an open <dialog> the calendar must be in the dialog, or it is drawn behind it
        setHost(from.closest('dialog[open]') ?? document.body);
        setOpen(i);
    };
    useEffect(() => {
        if (open === null)
            return;
        // the scrim closes on its own click: closing on the press would let the tap fall through to the page
        const outside = (e) => { const t = e.target; if (!t.classList?.contains('df-scrim') && !pop.current?.contains(t) && !boxes.current.some((b) => b?.contains(t)))
            close(false); };
        const esc = (e) => { if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
        } };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', esc, true);
        const overflow = document.documentElement.style.overflow;
        const place = () => {
            const el = pop.current, box = boxes.current[open];
            if (!el || !box)
                return;
            if (phone) {
                el.style.left = el.style.top = '';
                return;
            }
            const r = box.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
            el.style.left = `${Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8))}px`;
            const below = r.bottom + 6, above = r.top - 6 - h;
            el.style.top = `${Math.max(8, below + h > window.innerHeight - 8 && above >= 8 ? above : Math.min(below, window.innerHeight - h - 8))}px`;
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        if (phone)
            document.documentElement.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', esc, true);
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
            document.documentElement.style.overflow = overflow;
        };
    }, [open, phone, host]);
    const pick = (day) => {
        setTyping(ends.map(() => null));
        if (!range) {
            write(0, day);
            close();
            return;
        }
        const r = pickRange({ from: values[0], to: values[1] }, open, day, { min: ends[0].min, max, disabled: disabledDates });
        if (r.refused)
            return setSaid(r.refused);
        writeAll([r.from, r.to]);
        if (r.next === null)
            return close();
        setSaid(r.next ? 'Now pick the last day.' : 'Now pick the first day.');
        setOpen(r.next);
        back.current = fields.current[1] ?? back.current;
    };
    // Tab stays in the calendar while it has the keyboard
    const trap = (e) => {
        if (e.key !== 'Tab')
            return;
        const all = [...pop.current.querySelectorAll('button:not([disabled]), select')].filter((x) => x.tabIndex >= 0);
        const edge = e.shiftKey ? all[0] : all[all.length - 1];
        if (document.activeElement === edge) {
            e.preventDefault();
            (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
        }
    };
    const sheet = open === null ? null : (_jsxs(_Fragment, { children: [phone && _jsx("div", { className: "df-scrim", onClick: () => close() }), _jsxs("div", { className: "df-pop", role: "dialog", "aria-modal": phone || undefined, "aria-label": range ? 'Choose the first and last day' : title ? `Choose a date: ${title}` : 'Choose a date', ref: pop, onKeyDown: trap, children: [range && _jsx("div", { className: "df-pop__sides", children: ['First day', 'Last day'].map((word, i) => (_jsxs("button", { type: "button", className: "df-pop__side", "aria-pressed": open === i, onClick: () => {
                                setOpen(i);
                                setSaid('');
                                requestAnimationFrame(() => pop.current?.querySelector('[data-date][tabindex="0"]')?.focus({ preventScroll: true }));
                            }, children: [_jsx("small", { children: typeof ends[i].label === 'string' ? ends[i].label : word }), values[i] ? pretty(values[i]) : 'Pick a day'] }, word))) }), _jsx(CalendarFor, { take: grab, months: range && !phone ? 2 : 1, from: values[0], to: range ? values[1] : values[0], limits: range ? { min: ends[0].min, max, disabled: disabledDates } : limits(0), onPick: pick }), _jsx("p", { className: "df-pop__said", role: "status", children: said }), _jsxs("div", { className: "df-pop__foot", children: [_jsx("button", { type: "button", className: "df-pop__clear", onClick: () => { setTyping(ends.map(() => null)); writeAll(ends.map(() => '')); close(); }, children: "Clear" }), _jsx("button", { type: "button", className: "df-pop__done", onClick: () => close(), children: "Done" })] })] })] }));
    return (_jsxs(_Fragment, { children: [ends.map((end, i) => {
                const { value: _v, defaultValue: _d, min: _m, label, id: idProp, name, form, className, onChange: _c, onClick, onBlur, onFocus, onKeyDown, placeholder, disabled, readOnly, autoFocus, ...rest } = end;
                const id = idProp ?? `${auto}-${i}`;
                const value = values[i];
                const field = (_jsxs("div", { className: "df", ref: (el) => { boxes.current[i] = el; }, children: [_jsx("input", { ...rest, ref: (el) => { fields.current[i] = el; }, id: id, type: "text", className: `df__text ${className ?? 'df__input'}`, "data-keep": "off", autoComplete: "off", inputMode: "numeric", placeholder: placeholder ?? 'YYYY-MM-DD', disabled: disabled, readOnly: readOnly, autoFocus: autoFocus, "aria-haspopup": "dialog", value: typing[i] ?? (value ? pretty(value) : ''), 
                            // a phone's box is for typing: the sheet would cover the keyboard, so there the calendar button opens it
                            onClick: (e) => { onClick?.(e); if (!phone)
                                show(i, e.currentTarget, false); }, onFocus: (e) => {
                                onFocus?.(e);
                                if (readOnly || !value)
                                    return;
                                // the words become the typed form at once, selected, so typing or a paste replaces the whole date
                                const el = e.currentTarget;
                                el.value = value;
                                el.select();
                                setTyping((a) => setAt(a, i, value));
                            }, onChange: (e) => {
                                const text = e.target.value;
                                setTyping((a) => setAt(a, i, text));
                                // while it is partly typed the last good day stays ("2027-01-1" is on its way to the 18th)
                                if (!text.trim() || /^\d{4}\D?\d{2}\D?\d{2}$/.test(text.trim())) {
                                    const day = typedDay(text);
                                    if (day || !text.trim())
                                        write(i, day);
                                }
                            }, onBlur: (e) => { const day = typedDay(typing[i] ?? ''); if (day)
                                write(i, day); setTyping((a) => (a[i] && !typedDay(a[i]) ? a : setAt(a, i, null))); onBlur?.(e); }, onKeyDown: (e) => {
                                onKeyDown?.(e);
                                if (e.key === 'Enter') {
                                    const day = typedDay(typing[i] ?? '');
                                    if (day)
                                        write(i, day);
                                }
                                if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    show(i, e.currentTarget, true);
                                }
                                else if (e.key === 'Tab' || e.key === 'Enter')
                                    setOpen(null);
                            } }), _jsx("input", { type: "text", hidden: true, ref: (el) => { held.current[i] = el; }, name: name, form: form, disabled: disabled, value: value, onChange: (e) => changed(i, e) }), _jsx("button", { type: "button", className: "df__open", "aria-label": "Open calendar", "aria-haspopup": "dialog", "aria-expanded": open === i, disabled: disabled || readOnly, onClick: (e) => { e.preventDefault(); if (open === i)
                                close();
                            else
                                show(i, e.currentTarget, true); }, children: ICON })] }));
                return label ? _jsxs("div", { className: "df-field", children: [_jsx("label", { htmlFor: id, children: label }), field] }, i) : _jsx("div", { className: "df-field", children: field }, i);
            }), host && sheet && createPortal(sheet, host)] }));
}
/** The calendar takes the keyboard only when it was opened to be used with it (not when a click put the caret in the text box). */
function CalendarFor({ take, ...p }) {
    const box = useRef(null);
    useEffect(() => { if (take.current)
        box.current?.querySelector('[data-date][tabindex="0"]')?.focus({ preventScroll: true }); }, [take]);
    return _jsx("div", { ref: box, children: _jsx(Calendar, { ...p }) });
}
export function DateField({ max, disabledDates, ...end }) {
    return _jsx(Dates, { ends: [end], max: max, disabledDates: disabledDates });
}
export function DateRangeField({ startName = 'start', endName = 'end', startLabel = 'First day', endLabel = 'Last day', start, end, defaultStart, defaultEnd, min, max, disabledDates, required, disabled, className, onChange }) {
    const shared = { required, disabled, className, min };
    return _jsx(Dates, { max: max, disabledDates: disabledDates, onValues: ([from = '', to = '']) => onChange?.({ from, to }), ends: [
            { ...shared, name: startName, label: startLabel, value: start, defaultValue: defaultStart },
            { ...shared, name: endName, label: endLabel, value: end, defaultValue: defaultEnd },
        ] });
}
