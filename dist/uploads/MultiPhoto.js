'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
import { useDrawn, useUploads } from "./use.js";
/** Many photos at once from the camera roll, or one from the camera. The person can carry on while they send. */
export function MultiPhoto({ box, group, sender, args, label, hint, max = 40, already = 0, accept = 'image/*', maxMb = 25, shrink = true, keep = true, alone = false, camera = true, chooseLabel, disabled, buttonClass, onChange, testId = 'multi-photo' }) {
    useUploads(box);
    const drawn = useDrawn();
    const w = box.words;
    const id = useId();
    const roll = useRef(null), shot = useRef(null), first = useRef(null), list = useRef(null);
    const [note, setNote] = useState('');
    const jobs = drawn ? box.group(group) : [];
    const room = Math.max(0, max - already - jobs.length);
    const btn = buttonClass ?? 'akup-btn';
    useEffect(() => box.show(group), [box, group]);
    const seen = useRef('');
    useEffect(() => {
        const now = jobs.filter((j) => j.state === 'done').map((j) => j.id).join();
        if (now !== seen.current) {
            seen.current = now;
            onChange?.(box.results(group));
        }
    });
    function add(input) {
        const files = [...(input.files ?? [])];
        input.value = ''; // the same photo can be picked again after Remove
        if (!files.length)
            return;
        let signedOut = false;
        for (const f of files.slice(0, room)) {
            if (box.add({ group, file: f, name: f.name, sender, args, limit: { accept, bytes: maxMb * 1024 * 1024 }, shrink, keep, alone }) === null)
                signedOut = true;
        }
        setNote(signedOut ? w.signIn : files.length > room ? w.over(files.length - room, max) : '');
    }
    function remove(j, at) {
        box.remove(j.id);
        setNote('');
        // the keyboard stays where it was: the next photo, else the button
        requestAnimationFrame(() => { const left = list.current?.querySelectorAll('[data-remove]'); (left?.[Math.min(at, left.length - 1)] ?? first.current)?.focus(); });
    }
    return (_jsxs("div", { className: "akup", role: "group", "aria-labelledby": `${id}-l`, "aria-describedby": hint ? `${id}-h` : undefined, "data-testid": testId, children: [_jsx("p", { className: "akup-label", id: `${id}-l`, children: label }), hint ? _jsx("p", { className: "akup-hint", id: `${id}-h`, children: hint }) : null, _jsxs("div", { className: "akup-actions", children: [_jsx("button", { type: "button", ref: first, className: btn, disabled: disabled || room === 0, onClick: () => roll.current?.click(), children: chooseLabel ?? w.choose }), camera ? _jsx("button", { type: "button", className: `${btn} akup-camera`, disabled: disabled || room === 0, onClick: () => shot.current?.click(), children: w.camera }) : null] }), _jsx("input", { ref: roll, type: "file", multiple: max > 1, accept: accept, hidden: true, tabIndex: -1, "aria-hidden": "true", onChange: (e) => add(e.currentTarget), "data-testid": `${testId}-input` }), camera ? _jsx("input", { ref: shot, type: "file", accept: "image/*", capture: "environment", hidden: true, tabIndex: -1, "aria-hidden": "true", onChange: (e) => add(e.currentTarget) }) : null, _jsx("p", { className: "akup-note", role: "status", children: [note, drawn ? box.line(group) : ''].filter(Boolean).join(' ') }), jobs.length ? (_jsx("ul", { className: "akup-list", ref: list, children: jobs.map((j, i) => {
                    const bad = j.state === 'refused';
                    return (_jsxs("li", { className: bad ? 'akup-item akup-item--bad' : 'akup-item', "data-state": j.state, children: [_jsx(Thumb, { job: j }), _jsx("p", { className: "akup-state", children: bad ? _jsxs(_Fragment, { children: [_jsx("b", { children: j.name || w.photo(i + 1) }), " ", j.error] })
                                    : j.state === 'done' ? w.done : j.state === 'sending' ? `${w.sending}${j.progress ? ` ${j.progress}%` : ''}` : j.error ? w.retrying : w.waiting }), _jsxs("div", { className: "akup-actions", children: [bad ? _jsx("button", { type: "button", className: "akup-btn akup-btn--sm", "aria-label": `${w.retry} ${w.photo(i + 1)}`, onClick: () => box.retry(j.id), children: w.retry }) : null, _jsx("button", { type: "button", "data-remove": true, className: "akup-btn akup-btn--sm", "aria-label": `${w.remove} ${w.photo(i + 1)}`, onClick: () => remove(j, i), children: w.remove })] })] }, j.id));
                }) })) : null] }));
}
// a small drawing, not the photo itself: twelve full photos on screen are too much for a phone's memory
function Thumb({ job }) {
    const ref = useRef(null);
    const [drawn, setDrawn] = useState(false);
    const { id } = job;
    const file = useRef(job.file);
    useEffect(() => {
        let off = false;
        const f = file.current;
        if (!f || !f.type.startsWith('image/'))
            return;
        createImageBitmap(f, { resizeWidth: 240, resizeQuality: 'medium' }).then((b) => {
            const c = ref.current;
            if (!off && c) {
                c.width = c.height = 240;
                const k = Math.max(240 / b.width, 240 / b.height);
                c.getContext('2d')?.drawImage(b, (240 - b.width * k) / 2, (240 - b.height * k) / 2, b.width * k, b.height * k);
                setDrawn(true);
            }
            b.close();
        }).catch(() => { });
        return () => { off = true; };
    }, [id]);
    return (_jsxs("div", { className: "akup-thumb", "aria-hidden": "true", children: [_jsx("canvas", { ref: ref, hidden: !drawn }), drawn ? null : _jsx("span", { children: job.type === 'application/pdf' ? 'PDF' : job.name || 'Photo' })] }));
}
