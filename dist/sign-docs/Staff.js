'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { fillKnown, findFields, KIND_WORD, MAX_FIELDS, MAX_MB, MAX_SIGNERS, named, nextId, onPage, problems, shareOut, signDay, signerOf, signWhen, SIZE, withoutSigner } from "./model.js";
import { boxAt, PdfPages, PlaceText } from "./PdfPages.js";
import { readPages } from "./pdf-view.js";
import { post } from "./post.js";
const KINDS = Object.keys(KIND_WORD);
const NOBODY = { name: '', email: '', party_kind: 'other', party_id: '' };
const BUSY = 'One moment: this is still working.';
const lostWords = (lost) => (lost?.length ? `The email to ${lost.join(' and ')} did not go out. Send it again below, or copy the link.` : undefined);
/** One person who signs: find someone on file, or type a name and an email. */
function Signer({ n, of, value, words, onChange, remove }) {
    const id = useId();
    const [q, setQ] = useState('');
    const [found, setFound] = useState(null);
    const typed = q.trim();
    useEffect(() => {
        if (typed.length < 2)
            return;
        const stop = new AbortController();
        const t = setTimeout(async () => {
            try {
                const r = await fetch(`${words.api}?q=${encodeURIComponent(typed)}`, { cache: 'no-store', signal: stop.signal });
                if (r.ok)
                    setFound({ q: typed, people: (await r.json()).people });
            }
            catch { /* a newer search replaced this one, or the network is away: a name and email can be typed */ }
        }, 200);
        return () => { clearTimeout(t); stop.abort(); };
    }, [typed, words.api]);
    const list = typed.length >= 2 && found?.q === typed ? found.people : null;
    return (_jsxs("fieldset", { className: "sd-signer", "data-n": of > 1 ? n % 5 : undefined, "data-testid": "signer", children: [_jsx("legend", { children: of > 1 ? `Signer ${n + 1}` : 'Who signs' }), value.party_kind !== 'other' ? (_jsxs("p", { className: "sd-row", "data-testid": "picked-signer", children: [_jsxs("span", { children: [words.party[value.party_kind] ?? 'Person', " on file"] }), _jsx("button", { type: "button", className: "sd-link", onClick: () => onChange({ ...value, party_kind: 'other', party_id: '' }), children: "Someone else" })] })) : (_jsxs("div", { className: "sd-field", children: [_jsxs("label", { htmlFor: `${id}-q`, children: ["Find ", words.find] }), _jsx("input", { id: `${id}-q`, type: "search", value: q, onChange: (e) => setQ(e.target.value), placeholder: "Name, business or email", autoComplete: "off", maxLength: 60 }), list && (list.length ? (_jsx("ul", { className: "sd-people", "data-testid": "people", children: list.map((p) => (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => { onChange({ party_kind: p.kind, party_id: p.id, name: p.name, email: p.email ?? '' }); setQ(''); }, children: [_jsxs("strong", { children: [p.name, p.business && p.business !== p.name ? `, ${p.business}` : ''] }), _jsx("span", { className: "sd-small", children: words.party[p.kind] ?? '' })] }) }, `${p.kind}${p.id}`))) })) : _jsx("p", { role: "status", className: "sd-note", children: "Nobody found. Type their name and email below." }))] })), _jsxs("div", { className: "sd-two", children: [_jsxs("label", { className: "sd-field", children: ["Full name", _jsx("input", { required: true, minLength: 2, maxLength: 120, autoComplete: "off", value: value.name, onChange: (e) => onChange({ ...value, name: e.target.value }) })] }), _jsxs("label", { className: "sd-field", children: ["Email", _jsx("input", { type: "email", required: true, maxLength: 200, autoComplete: "off", value: value.email, onChange: (e) => onChange({ ...value, email: e.target.value }) })] })] }), remove && _jsxs("button", { type: "button", className: "sd-link", onClick: remove, children: ["Take ", value.name.trim() || `signer ${n + 1}`, " off"] })] }));
}
function Signers({ value, words, onChange, onRemove }) {
    // each keeps its own search box when another is taken off
    const keys = useRef([]), next = useRef(0);
    while (keys.current.length < value.length)
        keys.current.push(next.current++);
    return (_jsxs("div", { className: "sd-stack", children: [value.map((s, i) => _jsx(Signer, { n: i, of: value.length, value: s, words: words, onChange: (v) => onChange(value.map((x, k) => (k === i ? v : x))), remove: value.length > 1 ? () => { keys.current.splice(i, 1); onRemove ? onRemove(i) : onChange(value.filter((_, k) => k !== i)); } : undefined }, keys.current[i])), value.length < MAX_SIGNERS && _jsx("button", { type: "button", className: "sd-btn sd-quiet", onClick: () => onChange([...value, NOBODY]), children: "Add another signer" })] }));
}
// ---------------------------------------------------------------- upload
/** A new document to sign: the PDF, its title and who signs. The next page finds the places in it. */
export function SignDocUpload({ words }) {
    const router = useRouter();
    const [who, setWho] = useState([NOBODY]);
    const [title, setTitle] = useState(''), own = useRef(false); // own: they typed it, so another file does not change it
    const [state, setState] = useState({ busy: false });
    async function send(e) {
        e.preventDefault();
        const body = new FormData(e.currentTarget), file = body.get('file');
        if (file instanceof File && file.size > MAX_MB * 1024 * 1024)
            return setState({ busy: false, error: `The file is larger than ${MAX_MB} MB.` });
        body.set('signers', JSON.stringify(who));
        setState({ busy: true });
        const r = await post(words.api, body);
        if (r.ok)
            router.push(`${words.base}/${r.id}`);
        else
            setState({ busy: false, error: r.message });
    }
    return (_jsxs("form", { onSubmit: (e) => void send(e), className: "sd sd-stack", "data-testid": "doc-upload", children: [_jsxs("div", { className: "sd-two", children: [_jsxs("label", { className: "sd-field", children: ["PDF, up to ", MAX_MB, " MB", _jsx("input", { name: "file", type: "file", required: true, accept: ".pdf,application/pdf", onChange: (e) => { const n = e.target.files?.[0]?.name; if (n && !own.current)
                                    setTitle(n.replace(/\.pdf$/i, '').replace(/[._-]+/g, ' ').trim().slice(0, 100)); } })] }), _jsxs("label", { className: "sd-field", children: ["Title, as the signer sees it", _jsx("input", { name: "title", required: true, minLength: 2, maxLength: 100, value: title, onChange: (e) => { own.current = !!e.target.value; setTitle(e.target.value); } })] })] }), _jsx(Signers, { value: who, onChange: setWho, words: words }), _jsx("button", { type: "submit", disabled: state.busy, title: state.busy ? BUSY : undefined, className: "sd-btn", children: state.busy ? 'Uploading' : 'Upload and find the places' }), state.error && _jsx("p", { role: "alert", className: "sd-bad", children: state.error })] }));
}
// ---------------------------------------------------------------- one document
/** The page of one document: the editor while it is a draft, then who signed, reminders, links and the signed copy. */
export function SignDoc({ doc, words }) {
    const [lost, setLost] = useState();
    return doc.state === 'draft' ? _jsx(Editor, { doc: doc, words: words, onSent: (l) => setLost(lostWords(l)) }, doc.id) : _jsx(Status, { doc: doc, words: words, lost: lost, setLost: setLost }, doc.id);
}
const signersOf = (d) => d.signers.map((s) => ({ name: s.name, email: s.email, party_kind: s.party_kind, party_id: s.party_id ?? '' }));
/** A draft: the places on its pages, found by the tool and checked by staff, who signs, and Send. Every change saves itself. */
function Editor({ doc, words, onSent }) {
    const router = useRouter(), api = `${words.api}/${doc.id}`, id = useId();
    const [fields, setFields] = useState(doc.fields);
    const [details, setDetails] = useState({ title: doc.title, after_note: doc.after_note ?? '', signers: signersOf(doc) });
    const [picked, setPicked] = useState(null);
    const [save, setSave] = useState({ state: 'saved' });
    const [found, setFound] = useState(null);
    const [send, setSend] = useState({ busy: false });
    const pdf = useRef(null), version = useRef(doc.updated_at), latest = useRef({ fields, details });
    useEffect(() => { latest.current = { fields, details }; });
    // one save at a time, always of what is on the screen now
    const queue = useRef(Promise.resolve(true));
    const flush = useCallback(() => (queue.current = queue.current.then(async () => {
        setSave({ state: 'saving' });
        const r = await post(api, { what: 'save', ...latest.current.details, fields: latest.current.fields });
        if (r.ok)
            version.current = r.updated_at;
        setSave(r.ok ? { state: 'saved' } : { state: 'error', message: r.message });
        return r.ok;
    })), [api]);
    const [edits, setEdits] = useState(0);
    // not while it is being sent: a save in between would make a newer version than the one that is sent, and the send is refused
    const sending = useRef(false);
    useEffect(() => { if (!edits)
        return; const t = setTimeout(() => { if (!sending.current)
        void flush(); }, 700); return () => clearTimeout(t); }, [edits, flush]);
    const change = useCallback((next) => { setFields(next); setEdits((n) => n + 1); }, []);
    const set = (fid, p) => change((all) => all.map((f) => (f.id === fid ? onPage({ ...f, ...p }) : f)));
    const edit = (p) => { setDetails((d) => ({ ...d, ...p })); setEdits((n) => n + 1); };
    const search = useCallback(async (replace) => {
        if (!pdf.current)
            return;
        try {
            const first = latest.current.details.signers[0], known = doc.signers.find((s) => s.party_id && s.party_id === first.party_id)?.known;
            const got = fillKnown(shareOut(findFields(await readPages(pdf.current)), latest.current.details.signers.length), { email: first.email, phone: known?.phone, business: known?.business });
            setFound(got.length ? `Found ${got.length} ${got.length === 1 ? 'place' : 'places'}. Check them, then send.` : 'No places found in this PDF. Add them with the buttons.');
            if (got.length && (replace || !latest.current.fields.length)) {
                change(() => got);
                setPicked(null);
            }
        }
        catch {
            setFound('This PDF could not be searched. Add the places with the buttons.');
        }
    }, [change, doc.signers]);
    const onReady = useCallback((d) => { pdf.current = d; if (!latest.current.fields.length)
        void search(false); }, [search]);
    /** A new place in the middle of the page that is on the screen. */
    function add(kind) {
        if (fields.length >= MAX_FIELDS)
            return;
        let page = 1, y = 0.45, most = 0;
        for (const el of document.querySelectorAll('[data-page]')) {
            const r = el.getBoundingClientRect(), top = Math.max(r.top, 0), low = Math.min(r.bottom, window.innerHeight);
            if (low - top > most) {
                most = low - top;
                page = Number(el.dataset.page);
                y = ((top + low) / 2 - r.top) / r.height;
            }
        }
        // a new signature goes to the first signer who has none yet; everything else to the signer of the place that is picked
        const without = details.signers.findIndex((_, i) => !fields.some((f) => f.kind === 'signature' && signerOf(f) === i)), n = kind === 'signature' && without > 0 ? without : at?.who === 'signer' ? signerOf(at) : 0;
        const [w, h] = SIZE[kind], fid = nextId(fields);
        change((all) => [...all, { id: fid, kind, who: 'signer', ...(n ? { n } : {}), page, ...onPage({ x: 0.5 - w / 2, y: y - h / 2, w, h }), ...(kind === 'text' ? { required: true } : {}) }]);
        setPicked(fid);
    }
    const remove = (fid) => { change((all) => all.filter((f) => f.id !== fid)); setPicked(null); };
    async function sendIt() {
        setSend({ busy: true });
        sending.current = true;
        const stop = (error) => { sending.current = false; setSend({ busy: false, error }); setEdits((n) => n + 1); };
        if (!(await flush()))
            return stop('It did not save, so it was not sent. Fix the message below first.');
        const r = await post(api, { what: 'send', updated_at: version.current });
        if (!r.ok)
            return stop(r.message);
        onSent(r.lost);
        router.refresh();
    }
    const wrong = useMemo(() => problems(fields, details.signers), [fields, details.signers]);
    const at = fields.find((f) => f.id === picked), many = details.signers.length > 1, mine = at && (at.kind === 'text' || at.kind === 'check');
    const nameOf = (n) => details.signers[n]?.name.trim() || `Signer ${n + 1}`;
    return (_jsxs("div", { className: "sd sd-split", children: [_jsxs("div", { className: "sd-main", children: [_jsxs("p", { className: "sd-row sd-note", children: [_jsx("span", { role: "status", children: found ?? 'Drag a place to move it, or its corner to size it. Arrow keys work too.' }), _jsx("button", { type: "button", className: "sd-link", onClick: () => void search(true), children: "Find the places again" })] }), _jsx("div", { className: "sd-tools", role: "toolbar", "aria-label": "Add a place", children: KINDS.map((k) => _jsxs("button", { type: "button", onClick: () => add(k), className: "sd-btn sd-quiet", children: ["Add ", KIND_WORD[k].toLowerCase()] }, k)) }), _jsx(PdfPages, { url: api, vendor: words.vendor, onReady: onReady, over: (n) => fields.filter((f) => f.page === n).map((f) => _jsx(Place, { f: f, who: nameOf(signerOf(f)), many: many, on: f.id === picked, pick: () => setPicked(f.id), set: (p) => set(f.id, p), remove: () => remove(f.id) }, f.id)) })] }), _jsxs("div", { className: "sd-side", children: [at && (_jsxs("section", { "aria-labelledby": `${id}-place`, className: "sd-card sd-now", "data-testid": "place-panel", children: [_jsxs("h2", { id: `${id}-place`, children: ["This place, page ", at.page] }), _jsxs("label", { className: "sd-field", children: ["What goes here", _jsx("select", { value: at.kind, onChange: (e) => { const kind = e.target.value, own = kind === 'text' || kind === 'check'; set(at.id, { kind, who: own ? at.who : 'signer', value: undefined, required: kind === 'text' && at.who === 'signer' ? true : undefined }); }, children: KINDS.map((k) => _jsx("option", { value: k, children: KIND_WORD[k] }, k)) })] }), (many || mine) && _jsxs("label", { className: "sd-field", children: ["Who fills it in", _jsxs("select", { value: at.who === 'us' ? 'us' : String(signerOf(at)), onChange: (e) => { const us = e.target.value === 'us'; set(at.id, { who: us ? 'us' : 'signer', n: us ? undefined : Number(e.target.value) || undefined, value: undefined, required: !us && at.kind === 'text' ? true : undefined }); }, children: [details.signers.map((_, i) => _jsx("option", { value: i, children: many ? nameOf(i) : 'The signer' }, i)), mine && _jsxs("option", { value: "us", children: [words.brand, ", before it is sent"] })] })] }), mine && _jsxs(_Fragment, { children: [_jsxs("label", { className: "sd-field", children: ["Name of this place", _jsx("input", { value: at.label ?? '', maxLength: 80, placeholder: "Business address", onChange: (e) => set(at.id, { label: e.target.value }) })] }), at.who === 'us' && at.kind === 'text' && _jsxs("label", { className: "sd-field", children: ["What we fill in", _jsx("input", { value: at.value ?? '', maxLength: 500, onChange: (e) => set(at.id, { value: e.target.value }) })] }), at.kind === 'check' && at.who === 'us' && _jsxs("label", { className: "sd-check", children: [_jsx("input", { type: "checkbox", checked: !!at.value, onChange: (e) => set(at.id, { value: e.target.checked ? 'yes' : undefined }) }), _jsx("span", { children: "Ticked" })] }), at.who === 'signer' && _jsxs("label", { className: "sd-check", children: [_jsx("input", { type: "checkbox", checked: !!at.required, onChange: (e) => set(at.id, { required: e.target.checked }) }), _jsx("span", { children: "They must fill this in" })] })] }), (at.kind === 'name' || at.kind === 'date' || at.kind === 'initials') && _jsx("p", { className: "sd-note", children: "This fills itself in when they sign." }), _jsx("button", { type: "button", onClick: () => remove(at.id), className: "sd-btn sd-quiet", children: "Remove this place" })] })), _jsxs("section", { "aria-labelledby": `${id}-details`, className: "sd-card", children: [_jsx("h2", { id: `${id}-details`, children: "Details" }), _jsxs("label", { className: "sd-field", children: ["Title", _jsx("input", { value: details.title, maxLength: 100, onChange: (e) => edit({ title: e.target.value }) })] }), _jsx(Signers, { value: details.signers, words: words, onChange: (signers) => edit({ signers }), onRemove: (i) => { change((all) => withoutSigner(all, i)); edit({ signers: details.signers.filter((_, k) => k !== i) }); setPicked(null); } }), _jsxs("label", { className: "sd-field", children: ["What we must do once it is signed (optional)", _jsx("input", { value: details.after_note, maxLength: 200, placeholder: "Set up their account", onChange: (e) => edit({ after_note: e.target.value }) }), _jsx("small", { children: "It becomes a To do when everyone has signed. Leave it empty if nobody must act." })] })] }), _jsxs("section", { "aria-labelledby": `${id}-send`, className: "sd-card", children: [_jsx("h2", { id: `${id}-send`, children: "Send" }), _jsxs("p", { className: "sd-note", children: [fields.length, " ", fields.length === 1 ? 'place' : 'places', ". ", many ? `Each of the ${details.signers.length} signers gets an email with their own private link. They can sign in any order.` : 'The signer gets an email with a private link.'] }), wrong.length > 0 && _jsx("ul", { className: "sd-wrong", "data-testid": "doc-problems", children: wrong.map((w) => _jsx("li", { children: w }, w)) }), _jsx("button", { type: "button", onClick: () => void sendIt(), disabled: send.busy || wrong.length > 0, title: wrong[0] ?? (send.busy ? BUSY : undefined), className: "sd-btn", children: send.busy ? 'Sending' : 'Send to be signed' }), send.error && _jsx("p", { role: "alert", className: "sd-bad", children: send.error }), _jsx("p", { role: save.state === 'error' ? 'alert' : 'status', "data-testid": "doc-save", className: save.state === 'error' ? 'sd-bad' : 'sd-note', children: save.state === 'error' ? `Not saved: ${save.message}` : save.state === 'saving' ? 'Saving' : 'Saved' })] }), _jsx(Withdraw, { api: api, draft: true, base: words.base })] })] }));
}
/** One place on a page: drag it, drag its corner, or use the arrow keys (Shift sizes it, Delete removes it). */
function Place({ f, who, many, on, pick, set, remove }) {
    const from = useRef(null);
    function down(e, size) {
        e.preventDefault();
        e.stopPropagation();
        pick();
        const page = e.currentTarget.closest('[data-page]').getBoundingClientRect();
        from.current = { x: e.clientX, y: e.clientY, f, size, w: page.width, h: page.height };
        e.currentTarget.setPointerCapture(e.pointerId);
        if (!size)
            e.currentTarget.focus();
    }
    function move(e) {
        const s = from.current;
        if (!s)
            return;
        const dx = (e.clientX - s.x) / s.w, dy = (e.clientY - s.y) / s.h;
        set(s.size ? { w: Math.min(s.f.w + dx, 1 - s.f.x), h: Math.min(s.f.h + dy, 1 - s.f.y) } : { x: s.f.x + dx, y: s.f.y + dy });
    }
    const up = () => { from.current = null; };
    function key(e) {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (d) {
            e.preventDefault();
            set(e.shiftKey ? { w: f.w + d[0] * 0.01, h: f.h + d[1] * 0.005 } : { x: f.x + d[0] * 0.005, y: f.y + d[1] * 0.005 });
        }
        else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            remove();
        }
    }
    const word = KIND_WORD[f.kind], us = f.who === 'us', first = who.split(' ')[0];
    const text = us ? (f.kind === 'check' ? (f.value ? 'X' : '') : f.value ?? '') : f.kind === 'check' ? '' : many ? `${first}: ${f.kind === 'text' && f.label ? f.label : word}` : f.kind === 'name' ? who : f.label && f.kind === 'text' ? f.label : word;
    return (_jsxs("div", { className: "sd-at", style: boxAt(f), children: [_jsx("button", { type: "button", "data-testid": "place", "data-kind": f.kind, "data-us": us || undefined, "data-n": many && !us ? signerOf(f) % 5 : undefined, "aria-pressed": on, "aria-label": many && !us && text ? `${text}, for ${who}, page ${f.page}` : named(`${word}${f.label ? `, ${f.label}` : ''}${many && !us ? `, for ${who}` : ''}, page ${f.page}`, text), onClick: pick, onKeyDown: key, onPointerDown: (e) => down(e, false), onPointerMove: move, onPointerUp: up, onPointerCancel: up, className: "sd-place sd-grab", children: _jsx(PlaceText, { kind: f.kind, h: f.h, children: text }) }), on && _jsx("span", { "aria-hidden": true, "data-testid": "place-corner", onPointerDown: (e) => down(e, true), onPointerMove: move, onPointerUp: up, onPointerCancel: up, className: "sd-corner" })] }));
}
/** A draft goes at once. A sent one stops its links; once somebody has signed it needs a reason, and they are told. */
function Withdraw({ api, draft = false, any = false, base, said }) {
    const router = useRouter();
    const [note, setNote] = useState(''), [state, setState] = useState({ busy: false });
    async function go(e) {
        e.preventDefault();
        setState({ busy: true });
        const r = await post(api, { what: 'withdraw', note });
        if (!r.ok)
            return setState({ busy: false, error: r.message });
        said?.(r.lost);
        if (draft && base)
            router.push(base);
        else
            router.refresh();
    }
    return (_jsxs("details", { className: "sd-more", children: [_jsx("summary", { children: draft ? 'Take this draft away' : 'Withdraw it' }), _jsxs("form", { onSubmit: (e) => void go(e), className: "sd-stack", children: [!draft && _jsxs(_Fragment, { children: [_jsxs("label", { className: "sd-field", children: [any ? 'Why (the people who signed read this)' : 'Why, for our own record (optional)', _jsx("input", { value: note, onChange: (e) => setNote(e.target.value), maxLength: 300, required: any, minLength: any ? 5 : undefined })] }), _jsxs("p", { className: "sd-note", children: ["The links stop at once and show nothing.", any ? ' The people who signed get an email with your reason.' : ''] })] }), _jsx("button", { type: "submit", disabled: state.busy, title: state.busy ? BUSY : undefined, className: "sd-btn sd-quiet", children: draft ? 'Take it away' : 'Withdraw' }), state.error && _jsx("p", { role: "alert", className: "sd-bad", children: state.error })] })] }));
}
function Status({ doc: d, words, lost, setLost }) {
    const router = useRouter(), api = `${words.api}/${d.id}`, tz = words.timeZone, id = useId();
    const [busy, setBusy] = useState(null);
    const [said, setSaid] = useState(null);
    const waits = ['sent', 'opened', 'part', 'expired'].includes(d.state), many = d.signers.length > 1;
    async function act(key, body, done) {
        setBusy(key);
        setSaid(null);
        setLost(undefined);
        const r = await post(api, body);
        setBusy(null);
        if (!r.ok)
            return setSaid({ text: r.message, bad: true });
        if (r.id)
            return router.push(`${words.base}/${r.id}`);
        if (r.url) {
            const copied = await navigator.clipboard.writeText(r.url).then(() => true, () => false);
            return setSaid({ text: `${copied ? 'Copied.' : 'Copy the link below.'} Give it to this person only: it opens their page.`, url: r.url });
        }
        if (r.lost?.length)
            setLost(lostWords(r.lost));
        else
            setSaid({ text: done });
        router.refresh();
    }
    const btn = (key, label, body, done, quiet = true) => _jsx("button", { type: "button", className: `sd-btn${quiet ? ' sd-quiet' : ''}`, disabled: !!busy, title: busy ? BUSY : undefined, onClick: () => void act(key, body, done), children: busy === key ? 'One moment' : label });
    const steps = [['Uploaded', `${signWhen(d.created_at, tz)}${d.by ? ` by ${d.by}` : ''}`], ['Sent', d.sent_at ? signWhen(d.sent_at, tz) : ''], ['Signed by everyone', d.signed_at ? signWhen(d.signed_at, tz) : ''], ['Withdrawn', d.withdrawn_at ? `${signWhen(d.withdrawn_at, tz)}${d.withdrawn_why ? `: ${d.withdrawn_why}` : ''}` : '']];
    return (_jsxs("div", { className: "sd sd-split", children: [_jsx("section", { "aria-labelledby": `${id}-next`, className: "sd-side sd-first", children: _jsxs("div", { className: "sd-card sd-now", "data-testid": "doc-next", children: [_jsx("h2", { id: `${id}-next`, children: d.state === 'signed' ? 'Signed' : waits ? (many ? 'Waiting for signatures' : 'Waiting for their signature') : 'Not signed' }), lost && _jsx("p", { role: "alert", className: "sd-bad", children: lost }), d.state === 'signed' && (d.filed ? _jsx("a", { href: `${api}?what=signed`, className: "sd-btn", children: "Download the signed PDF" }) : _jsx("p", { role: "status", className: "sd-note", children: "The signed PDF is being made. It shows here in a minute." })), _jsx("ul", { className: "sd-list", children: d.signers.map((s) => (_jsxs("li", { "data-testid": "signer-row", children: [_jsxs("p", { children: [_jsx("strong", { children: s.name }), " ", _jsx("span", { className: "sd-small", children: words.party[s.party_kind] ?? '' })] }), _jsx("p", { className: "sd-small sd-break", children: s.email }), _jsx("p", { children: s.signed_at ? `Signed ${signWhen(s.signed_at, tz)}` : !waits ? 'Did not sign' : s.ended ? 'Their link has ended' : `${s.opened_at ? `Opened ${signWhen(s.opened_at, tz)}` : 'Not opened yet'}, the link works until ${signDay(s.link_until, tz)}` }), waits && !s.signed_at && _jsxs("div", { className: "sd-row", children: [s.can_remind ? btn(`r${s.id}`, s.told_at && !s.ended ? 'Send a reminder' : 'Send the email again', { what: 'remind', signer: s.id }, `Sent to ${s.name}.`) : _jsx("span", { className: "sd-note", children: s.told_count >= 10 ? 'They got 10 emails about this. Call them.' : 'They got an email today. You can remind them tomorrow.' }), !s.ended && btn(`l${s.id}`, 'Copy the link', { what: 'link', signer: s.id }, '')] })] }, s.id))) }), said && _jsx("p", { role: said.bad ? 'alert' : 'status', className: said.bad ? 'sd-bad' : 'sd-note', children: said.text }), said?.url && _jsx("input", { readOnly: true, value: said.url, "aria-label": "Private link", "data-testid": "doc-link", className: "sd-copy", onFocus: (e) => e.target.select() }), (d.state === 'withdrawn' || d.state === 'expired') && !d.any_signed && !d.files_gone && btn('reopen', 'Change it and send again', { what: 'reopen' }, ''), !d.files_gone && (d.any_signed || d.state === 'signed') && _jsxs("div", { className: "sd-stack", children: [btn('copy', 'Make a new one from it', { what: 'copy' }, ''), _jsx("p", { className: "sd-note", children: "For a longer period or a change. What is signed here stays signed." })] }), waits && _jsx(Withdraw, { api: api, any: d.any_signed, said: (l) => setLost(lostWords(l)) }), _jsxs("dl", { className: "sd-facts", children: [steps.filter(([, v]) => v).map(([k, v]) => _jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { children: v })] }, k)), d.from && _jsxs("div", { children: [_jsx("dt", { children: "Made from" }), _jsx("dd", { children: _jsx("a", { href: `${words.base}/${d.from.id}`, children: d.from.number }) })] })] }), d.after_note && _jsxs("p", { className: "sd-note", children: ["Once signed: ", d.after_note] }), !d.files_gone && _jsx("p", { children: _jsx("a", { href: api, children: "Download the PDF as sent" }) })] }) }), _jsx("div", { className: "sd-main", children: d.files_gone ? _jsx("p", { className: "sd-card sd-note", children: "The PDF was deleted with the account of the person who had to sign." }) : _jsx(PdfPages, { url: d.filed ? `${api}?what=signed` : api, vendor: words.vendor, over: (n) => (waits ? d.fields : []).filter((f) => f.page === n && f.who === 'signer' && !d.signers[signerOf(f)]?.signed_at).map((f) => (_jsx("span", { title: `${f.label ?? KIND_WORD[f.kind]}${many ? `, ${d.signers[signerOf(f)]?.name ?? ''}` : ''}`, className: "sd-place", "data-n": many ? signerOf(f) % 5 : undefined, style: boxAt(f) }, f.id))) }, d.filed ? 'signed' : 'sent') })] }));
}
