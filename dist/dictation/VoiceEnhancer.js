'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { supportsRecording, useDictation } from "./useDictation.js";
import { joinSpoken, voiceSpot, VOICE_ROOM } from "./core.js";
// REQ-112 (CarmaCars REQ-1190): one "Speak" button for every long text box in the staff and Admin portals (notes, messages), without touching each form: when a text area is focused a button shows inside its foot; the words
// are added to the end of what is typed, through the browser's own input event so the form's state sees them. A box opts out
// with data-voice="off" (passwords, search); short boxes (under 3 rows and under 200 characters) are left alone.
// Where a form already has its own Speak button (SpeakButton), data-voice="own" keeps this one away from it.
const eligible = (el) => {
    if (!(el instanceof HTMLTextAreaElement) || el.readOnly || el.disabled)
        return false;
    const v = el.dataset.voice;
    if (v === 'off' || v === 'own' || el.closest('[data-voice-skip]'))
        return false;
    if (el.parentElement?.querySelector('.speak'))
        return false; // the box already has its own Speak button
    if (v === 'on')
        return true;
    return el.rows >= 3 || el.maxLength >= 200 || el.maxLength < 0;
};
function put(el, text) {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    set?.call(el, joinSpoken(el.value, text, el.maxLength > 0 ? el.maxLength : undefined));
    el.dispatchEvent(new Event('input', { bubbles: true }));
}
/** Room for the button at the foot of the box, so it never stands on the words. The box keeps its height: nothing on the page moves. */
function makeRoom(el) {
    const { height, paddingBottom } = el.style, held = `${el.offsetHeight}px`;
    if (getComputedStyle(el).boxSizing === 'border-box')
        el.style.height = held;
    el.style.paddingBottom = `${VOICE_ROOM}px`;
    const follow = () => { if (el.selectionEnd === el.value.length)
        el.scrollTop = el.scrollHeight; }; // the line being typed stays above the button
    el.addEventListener('input', follow);
    follow();
    return () => {
        el.removeEventListener('input', follow);
        // both at once: with "reduce motion" every change takes a moment, and a box that is tall for that moment moves the page under a finger
        const { transition } = el.style;
        el.style.transition = 'none';
        el.style.paddingBottom = paddingBottom;
        if (el.style.height === held)
            el.style.height = height;
        void el.offsetHeight;
        el.style.transition = transition;
    };
}
export function VoiceEnhancer({ endpoint = '/api/voice/transcribe', buttonClass = 'akbr-btn' }) {
    const [box, setBox] = useState(null);
    const target = useRef(null);
    const dict = useDictation((t) => { if (target.current)
        put(target.current, t); }, endpoint);
    useEffect(() => {
        if (!supportsRecording())
            return;
        // On a phone or tablet the menu bar takes the foot of the window.
        const place = (el) => {
            const at = voiceSpot(el.getBoundingClientRect(), window.innerHeight - (window.innerWidth < 1024 ? 64 : 0));
            setBox(at && { el, ...at });
        };
        const onIn = (e) => { if (eligible(e.target)) {
            if (dict.state === 'idle')
                target.current = e.target;
            place(e.target);
        } };
        const onOut = (e) => { const next = e.relatedTarget; if (!next?.closest?.('[data-voice-button]') && dict.state === 'idle')
            setBox(null); };
        const onMove = () => { if (target.current && document.activeElement === target.current)
            place(target.current); };
        document.addEventListener('focusin', onIn);
        document.addEventListener('focusout', onOut);
        window.addEventListener('scroll', onMove, true);
        window.addEventListener('resize', onMove);
        return () => { document.removeEventListener('focusin', onIn); document.removeEventListener('focusout', onOut); window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', onMove); };
    }, [dict.state]);
    const el = box?.el;
    const [read, setRead] = useState(null); // a note goes away when the person types on
    useEffect(() => {
        if (!el || !dict.note)
            return;
        // after the event, never in it: this listener runs before the form's own, and a render in between puts the form's old words back over the new
        const typed = () => window.setTimeout(() => setRead(dict.note));
        el.addEventListener('input', typed);
        return () => el.removeEventListener('input', typed);
    }, [el, dict.note]);
    useEffect(() => (el ? makeRoom(el) : undefined), [el]);
    // an open window lies over the whole page and nothing outside it can be pressed: the button goes into the window of its box
    const own = useRef(null);
    const home = el?.closest('dialog[open]') ?? null;
    useLayoutEffect(() => {
        const b = own.current;
        if (!b || !box)
            return;
        // a panel that floats over the page (the chat) has its own height: the button stands just above it
        let up = 40;
        for (let n = box.el.parentElement; n; n = n.parentElement) {
            const c = getComputedStyle(n);
            if (c.position === 'fixed') {
                up = Math.max(up, (parseInt(c.zIndex, 10) || 0) + 1);
                break;
            }
        }
        b.style.zIndex = String(up);
        b.style.margin = '0';
        if (!home)
            return;
        const r = b.getBoundingClientRect();
        const x = box.left - r.left, y = box.foot - r.bottom;
        if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5)
            b.style.margin = `${y}px 0 0 ${x}px`;
    }, [box, home]);
    if (!box || !document.contains(box.el))
        return null;
    const button = (_jsxs("span", { ref: own, "data-voice-button": true, style: { position: 'fixed', top: box.foot, left: box.left, transform: 'translateY(-100%)', margin: 0, zIndex: 40, display: 'flex', flexDirection: 'column-reverse', gap: '0.25rem', alignItems: 'flex-start', maxWidth: box.width, whiteSpace: 'nowrap' }, "data-testid": "voice-enhancer", children: [dict.state === 'listening'
                ? _jsx("button", { type: "button", className: `${buttonClass} br-mic br-mic--on`, onClick: dict.stop, "aria-pressed": "true", children: "Stop speaking" })
                : _jsx("button", { type: "button", className: `${buttonClass} br-mic`, onClick: () => { target.current = box.el; setRead(null); dict.start(); }, disabled: dict.state === 'transcribing', children: dict.state === 'transcribing' ? 'Turning your voice into text…' : 'Speak instead of typing' }), dict.note && dict.note !== read ? _jsx("span", { className: "small err", role: "alert", style: { whiteSpace: 'normal', padding: '0.25rem 0.5rem', borderRadius: 6, background: '#fff', color: '#7f1d1d', fontSize: '0.875rem', lineHeight: 1.35 }, children: dict.note }) : null] }));
    return home ? createPortal(button, home) : button;
}
