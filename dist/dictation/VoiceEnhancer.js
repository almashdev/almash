'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { supportsRecording, useDictation } from "./useDictation.js";
import { joinSpoken } from "./core.js";
// REQ-112 (CarmaCars REQ-1190): one "Speak" button for every long text box in the staff and Admin portals (notes, messages), without touching each form: when a text area is focused a button shows under it; the words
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
export function VoiceEnhancer({ endpoint = '/api/voice/transcribe', buttonClass = 'akbr-btn' }) {
    const [box, setBox] = useState(null);
    const target = useRef(null);
    const dict = useDictation((t) => { if (target.current)
        put(target.current, t); }, endpoint);
    useEffect(() => {
        if (!supportsRecording())
            return;
        const place = (el) => { const r = el.getBoundingClientRect(); setBox({ el, top: Math.min(r.bottom + 4, window.innerHeight - 44), left: Math.max(8, r.left) }); };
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
    if (!box || !document.contains(box.el))
        return null;
    return (_jsxs("span", { "data-voice-button": true, style: { position: 'fixed', top: box.top, left: box.left, zIndex: 40, display: 'flex', gap: '0.5rem', alignItems: 'center', maxWidth: 'calc(100vw - 1rem)' }, "data-testid": "voice-enhancer", children: [dict.state === 'listening'
                ? _jsx("button", { type: "button", className: `${buttonClass} br-mic br-mic--on`, onClick: dict.stop, "aria-pressed": "true", children: "Stop speaking" })
                : _jsx("button", { type: "button", className: `${buttonClass} br-mic`, onClick: () => { target.current = box.el; dict.start(); }, disabled: dict.state === 'transcribing', children: dict.state === 'transcribing' ? 'Turning your voice into text…' : 'Speak instead of typing' }), dict.note ? _jsx("span", { className: "small err", role: "alert", children: dict.note }) : null] }));
}
