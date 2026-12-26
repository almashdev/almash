'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { initialsOf, KIND_WORD, named, shown, signDay } from "./model.js";
import { boxAt, PdfPages, PlaceText } from "./PdfPages.js";
import { post } from "./post.js";
/** The page of a signer: what to do now, or the signed copy. The business puts its own heading around it. */
export function SignDocument(p) {
    const { doc, token, timeZone, api = '/api/sign' } = p;
    if (doc.status === 'open')
        return _jsx(SignForm, { ...p });
    return (_jsxs("div", { className: "sd sd-card", "data-testid": "sign-done", children: [_jsxs("p", { children: [_jsxs("strong", { children: ["You signed this ", signDay(doc.signed_at, timeZone), "."] }), " Thank you, ", doc.name.split(' ')[0], "."] }), doc.filed ? _jsxs(_Fragment, { children: [_jsx("p", { children: "The signed copy is ready, with its certificate. We emailed you this link too." }), _jsx("a", { href: `${api}/${token}`, className: "sd-btn", children: "Download the signed PDF" })] })
                : doc.waiting ? _jsxs("p", { role: "status", children: [doc.waiting === 1 ? 'One more person has' : `${doc.waiting} more people have`, " to sign. We email you the signed copy when everyone has. You can close this page."] })
                    : _jsx("p", { role: "status", children: "We are making the signed copy. We email you the link to it in a few minutes, and you can close this page." })] }));
}
/** The PDF with their places marked, the same places as plain fields under it, then the signature and the consent. */
function SignForm({ token, doc, timeZone, consent, api = '/api/sign', vendor }) {
    const router = useRouter(), url = `${api}/${token}`;
    const [values, setValues] = useState({});
    const [name, setName] = useState('');
    const [method, setMethod] = useState('typed');
    const [agree, setAgree] = useState(false);
    const [inked, setInked] = useState(false);
    const [state, setState] = useState({ busy: false });
    const [tried, setTried] = useState(false);
    const pad = useRef(null);
    const today = signDay(new Date().toISOString(), timeZone);
    const mine = doc.fields.filter((f) => f.kind === 'text' || f.kind === 'check');
    const missing = [...mine.filter((f) => f.required && !values[f.id]?.trim()).map((f) => `Fill in ${f.label || `the place on page ${f.page}`}.`), ...(name.trim() ? [] : ['Type your full name.']), ...(method === 'drawn' && !inked ? ['Draw your signature.'] : []), ...(agree ? [] : ['Tick the box to agree.'])];
    const set = (id, v) => setValues((all) => ({ ...all, [id]: v }));
    const go = (id) => { const el = document.getElementById(id); el?.scrollIntoView({ block: 'center' }); el?.focus({ preventScroll: true }); };
    // the PDF is on the screen: only now is it "opened" (a mail program that follows the link is not a reader)
    const seen = useCallback(() => { void post(url, { what: 'seen' }); }, [url]);
    // what is missing goes away as they fill it in
    const error = tried && missing.length ? missing.join(' ') : state.error;
    async function sign(e) {
        e.preventDefault();
        setTried(true);
        if (missing.length || state.busy)
            return;
        setState({ busy: true });
        const r = await post(url, { method, signed_name: name, drawing: method === 'drawn' ? pad.current?.toDataURL('image/png') : undefined, consent: agree, file_sha256: doc.file_sha256, values });
        if (!r.ok)
            return setState({ busy: false, error: r.message });
        router.refresh();
        window.scrollTo({ top: 0 });
    }
    return (_jsxs("form", { onSubmit: (e) => void sign(e), className: "sd sd-sign", noValidate: true, children: [_jsxs("section", { "aria-labelledby": "sg-read", children: [_jsx("h2", { id: "sg-read", children: "1. Read it" }), _jsxs("p", { children: ["Your places are marked. Tap one to fill it in. ", _jsx("a", { href: url, children: "Download the PDF" })] }), _jsx(PdfPages, { url: url, vendor: vendor, onReady: seen, over: (n) => doc.fields.filter((f) => f.page === n).map((f) => {
                            const text = f.kind === 'signature' && method === 'drawn' ? (inked ? 'Signed below' : null) : shown(f, { name: f.kind === 'signature' ? name.trim() : doc.name, date: today, initials: initialsOf(doc.name), values });
                            return _jsx("button", { type: "button", onClick: () => go(f.kind === 'text' || f.kind === 'check' ? `sg-${f.id}` : 'sg-name'), "aria-label": named(`Go to ${f.label || KIND_WORD[f.kind]}`, text), "data-testid": "sign-place", className: "sd-place", style: boxAt(f), children: text && _jsx(PlaceText, { kind: f.kind, h: f.h, children: text }) }, f.id);
                        }) })] }), mine.length > 0 && (_jsxs("section", { "aria-labelledby": "sg-fill", children: [_jsx("h2", { id: "sg-fill", children: "2. Fill in your places" }), mine.map((f) => f.kind === 'check'
                        ? _jsxs("label", { className: "sd-check", children: [_jsx("input", { id: `sg-${f.id}`, type: "checkbox", checked: !!values[f.id], onChange: (e) => set(f.id, e.target.checked ? 'yes' : '') }), _jsxs("span", { children: [f.label || `Tick box on page ${f.page}`, f.required ? '' : ' (optional)'] })] }, f.id)
                        : _jsxs("label", { className: "sd-field", children: [f.label || `Text on page ${f.page}`, f.required ? '' : ' (optional)', _jsx("input", { id: `sg-${f.id}`, value: values[f.id] ?? '', maxLength: 500, onChange: (e) => set(f.id, e.target.value) })] }, f.id))] })), _jsxs("section", { "aria-labelledby": "sg-sign", className: "sd-card", children: [_jsxs("h2", { id: "sg-sign", children: [mine.length ? 3 : 2, ". Sign"] }), _jsxs("label", { className: "sd-field", children: ["Your full name, as on the document: ", doc.name, _jsx("input", { id: "sg-name", value: name, autoComplete: "name", maxLength: 120, onChange: (e) => setName(e.target.value) })] }), _jsx("div", { role: "group", "aria-label": "How you sign", className: "sd-tabs", children: ['typed', 'drawn'].map((m) => _jsx("button", { type: "button", "aria-pressed": method === m, onClick: () => { setMethod(m); setInked(false); }, children: m === 'typed' ? 'Use my typed name' : 'Draw my signature' }, m)) }), method === 'drawn' && _jsx(DrawPad, { pad: pad, inked: inked, setInked: setInked }), _jsxs("label", { className: "sd-check", children: [_jsx("input", { type: "checkbox", checked: agree, onChange: (e) => setAgree(e.target.checked) }), _jsx("span", { children: consent })] }), _jsx("button", { type: "submit", disabled: state.busy, className: "sd-btn", children: state.busy ? 'Signing' : 'Sign and finish' }), error && _jsx("p", { role: "alert", className: "sd-bad", children: error })] })] }));
}
function DrawPad({ pad, inked, setInked }) {
    const on = useRef(false);
    const at = (e) => { const r = e.currentTarget.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 900, ((e.clientY - r.top) / r.height) * 300]; };
    function down(e) {
        const c = e.currentTarget.getContext('2d');
        if (!c)
            return;
        e.currentTarget.setPointerCapture(e.pointerId);
        on.current = true;
        c.lineWidth = 6;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.strokeStyle = 'rgb(13, 26, 102)';
        c.beginPath();
        c.moveTo(...at(e));
    }
    function move(e) { const c = e.currentTarget.getContext('2d'); if (!on.current || !c)
        return; c.lineTo(...at(e)); c.stroke(); if (!inked)
        setInked(true); }
    const up = () => { on.current = false; };
    return (_jsxs("div", { className: "sd-pad", children: [_jsx("canvas", { ref: pad, width: 900, height: 300, "data-testid": "sign-pad", role: "img", "aria-label": "Draw your signature here with a finger or the mouse. You can use your typed name instead.", onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up }), _jsx("button", { type: "button", className: "sd-link", onClick: () => { pad.current?.getContext('2d')?.clearRect(0, 0, 900, 300); setInked(false); }, children: "Clear and draw again" })] }));
}
