'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from 'react';
import { OUTREACH_STATUS, STEP_WORDS, factLines, factsOf, kindBadge, kindLine, kindStep, totals, waitsForPerson } from "./model.js";
const TABS = [['kinds', 'Kinds'], ['contacts', 'Who'], ['words', 'Words']];
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const Badge = ({ t, children }) => _jsx("span", { className: "ako-badge", "data-tone": t, children: children });
const Letter = ({ l }) => _jsxs(_Fragment, { children: [_jsx("p", { children: _jsx("strong", { children: l.subject }) }), _jsx("p", { className: "ako-pre", children: l.body })] });
function Form({ fields, label, act, done, close }) {
    const [busy, setBusy] = useState(false);
    const send = async (e) => {
        e.preventDefault();
        if (busy)
            return;
        const v = Object.fromEntries([...new FormData(e.currentTarget).entries()].map(([k, x]) => [k, String(x)]));
        setBusy(true);
        const ok = await act(v);
        setBusy(false);
        if (ok)
            done?.();
    };
    return _jsxs("form", { className: "ako-form", onSubmit: send, children: [fields.map((f) => _jsxs("label", { children: [f.label, f.options ? _jsx("select", { name: f.name, defaultValue: String(f.value ?? ''), children: f.options.map(([v, l]) => _jsx("option", { value: v, children: l }, v)) })
                        : f.area ? _jsx("textarea", { name: f.name, rows: f.area, defaultValue: f.value ?? '', required: f.required }) : _jsx("input", { name: f.name, type: f.type ?? 'text', min: f.min, max: f.max, defaultValue: f.value ?? '', required: f.required })] }, f.name)), _jsxs("div", { className: "ako-row", children: [_jsx("button", { className: "ako-main", disabled: busy, children: label }), close && _jsx("button", { type: "button", onClick: close, children: "Cancel" })] })] });
}
function Kind({ d, k, act }) {
    const step = kindStep(d, k), [tone, word] = kindBadge(k), s = k.sample, [asks, setAsks] = useState(false);
    return _jsxs("section", { className: "ako-card", "aria-labelledby": `ako-${k.kind}`, children: [_jsxs("div", { className: "ako-head", children: [_jsx("h3", { id: `ako-${k.kind}`, children: k.label }), _jsx(Badge, { t: tone, children: word })] }), _jsx("p", { className: "ako-quiet", children: k.enabled || k.stopped_reason ? kindLine(k) : STEP_WORDS[step] }), _jsxs("details", { open: step === 'read' ? true : undefined, children: [_jsxs("summary", { children: ["Sample letter to ", s.organization] }), _jsxs("div", { className: "ako-letter", children: [_jsx(Letter, { l: s.letter }), _jsxs("p", { className: "ako-foot", children: [s.footer.us_notice && _jsxs(_Fragment, { children: [s.footer.us_notice, ". (Only in a letter to the United States)", _jsx("br", {})] }), "You are receiving this because ", s.footer.reason, ".", _jsx("br", {}), [s.footer.name, s.footer.legal_name].filter((x, i, a) => x && a.indexOf(x) === i).join(', '), _jsx("br", {}), s.footer.address ?? 'No mailing address is set', _jsx("br", {}), s.footer.site ?? 'No website is set', _jsx("br", {}), s.footer.reach ?? 'No email address or phone number is set', _jsx("br", {}), _jsx("u", { children: "Unsubscribe" })] })] }), k.openings.length > 1 && _jsxs("p", { className: "ako-quiet", children: ["The first line can also be: ", k.openings.slice(1).join(' ')] }), _jsx("p", { className: "ako-quiet", children: "Without an answer, one more:" }), _jsx("div", { className: "ako-letter", children: _jsx(Letter, { l: s.follow_up }) })] }), k.enabled ? _jsx("div", { className: "ako-row", children: _jsx("button", { type: "button", onClick: () => act({ kind: k.kind, enabled: false }, 'Off. Nothing more is sent.'), children: "Switch off" }) })
                : step === 'read' ? _jsx("div", { className: "ako-row", children: _jsx("button", { type: "button", className: "ako-main", onClick: () => act({ kind: k.kind, seen: k.words }, 'Noted. You can switch it on now.'), children: "I have read this letter" }) })
                    : step === 'switch on' && (asks ? _jsx(Form, { label: "Switch on", close: () => setAsks(false), done: () => setAsks(false), fields: [{ name: 'daily_max', label: 'At most this many letters a day', type: 'number', min: 1, max: 20, value: k.daily_max, required: true }], act: (v) => act({ kind: k.kind, enabled: true, daily_max: v.daily_max }, 'On. Letters go out on working days.') })
                        : _jsx("div", { className: "ako-row", children: _jsx("button", { type: "button", className: "ako-main", onClick: () => setAsks(true), children: "Switch on" }) }))] });
}
const OUTCOMES = [['note', 'Only a note'], ['published', 'They published it'], ['declined', 'They said no'], ['close', 'Do not write to them']];
const READY = ['ready', 'Write to them: they are in Canada or the United States'];
function Contact({ c, label, save }) {
    const [open, setOpen] = useState(false), [tone, word] = OUTREACH_STATUS[c.status];
    return _jsxs("li", { children: [_jsxs("div", { className: "ako-head", children: [_jsx("a", { href: c.page_url, target: "_blank", rel: "noopener noreferrer nofollow", children: c.organization }), _jsx(Badge, { t: tone, children: word })] }), _jsx("p", { className: "ako-quiet", children: [label, c.city, c.email, c.sent_at && `sent ${day(c.sent_at)}`].filter(Boolean).join(', ') }), (c.reason || c.note) && _jsx("p", { children: [c.reason, c.note].filter(Boolean).join('. ') }), c.published_url && _jsx("p", { children: _jsx("a", { href: c.published_url, target: "_blank", rel: "noopener noreferrer nofollow", children: "Open the article" }) }), open ? _jsx(Form, { label: "Save", close: () => setOpen(false), done: () => setOpen(false), act: (v) => save({ id: c.id, ...v }, 'Saved.'), fields: [{ name: 'outcome', label: 'What happened', options: waitsForPerson(c) ? [READY, ...OUTCOMES] : OUTCOMES, value: waitsForPerson(c) ? READY[0] : 'note' }, { name: 'published_url', label: 'Address of the article, when it is published', type: 'url' }, { name: 'note', label: 'Note', area: 2, value: c.note }] })
                : _jsx("div", { className: "ako-row", children: _jsx("button", { type: "button", "aria-label": `Record what happened with ${c.organization}`, onClick: () => setOpen(true), children: "Record" }) })] });
}
function Words({ k, s, act }) {
    const [edit, setEdit] = useState(false), title = k ? `Letter: ${k.label}` : `Article: ${s.title}`;
    return _jsxs("section", { className: "ako-card", children: [_jsxs("div", { className: "ako-head", children: [_jsx("h3", { children: title }), s && _jsx(Badge, { t: s.is_active ? 'on' : 'off', children: s.is_active ? 'Offered' : 'Off' })] }), edit ? _jsx(Form, { label: "Save", close: () => setEdit(false), done: () => setEdit(false), act: (v) => act(k ? { kind: k.kind, subject: v.subject, letter: v.letter, follow_up: v.follow_up, facts: factsOf(v.facts ?? '') } : { story: s.slug, title: v.title, pitch: v.pitch, article: v.article, good_until: v.good_until }, k ? 'Saved. Read the new sample before it goes on.' : 'Saved.'), fields: k ? [{ name: 'subject', label: 'Subject', value: k.subject, required: true }, { name: 'letter', label: 'Letter', area: 14, value: k.letter, required: true }, { name: 'follow_up', label: 'Follow-up', area: 7, value: k.follow_up, required: true },
                    { name: 'facts', label: 'Facts, one on a line: words of the letter => the page that says it', area: 5, value: factLines(k.facts), required: true }]
                    : [{ name: 'title', label: 'Title', value: s.title, required: true }, { name: 'pitch', label: 'What it is about', area: 3, value: s.pitch, required: true }, { name: 'article', label: 'Article', area: 14, value: s.article, required: true },
                        { name: 'good_until', label: 'Read the sources again by', type: 'date', value: s.good_until, required: true }] })
                : _jsxs(_Fragment, { children: [_jsxs("details", { children: [_jsx("summary", { children: k ? k.subject : s.pitch }), _jsx("p", { className: "ako-pre", children: k ? k.letter : s.article }), _jsx("ul", { className: "ako-facts", children: k ? k.facts.map((f) => _jsxs("li", { children: [f.say, " ", _jsx("span", { className: "ako-quiet", children: f.page })] }, f.say)) : s.sources.map((u) => _jsx("li", { children: _jsx("a", { href: u, target: "_blank", rel: "noopener noreferrer", children: u }) }, u)) })] }), _jsxs("div", { className: "ako-row", children: [_jsx("button", { type: "button", "aria-label": `Edit ${title}`, onClick: () => setEdit(true), children: "Edit" }), s && _jsx("button", { type: "button", onClick: () => act({ story: s.slug, is_active: !s.is_active }, s.is_active ? 'Off.' : 'Offered from now on.'), children: s.is_active ? 'Stop offering it' : 'Offer it' })] })] })] });
}
export function OutreachView({ d, tab, setTab, settings, record, said, error }) {
    const label = (x) => d.kinds.find((k) => k.kind === x)?.label ?? x;
    return _jsxs("div", { className: "ako", children: [_jsx("div", { className: "ako-tabs", role: "group", "aria-label": "Outreach", children: TABS.map(([t, l]) => _jsx("button", { type: "button", "aria-pressed": tab === t, onClick: () => setTab(t), children: l }, t)) }), _jsx("p", { className: "ako-said", role: "status", children: said }), error && _jsx("p", { className: "ako-bad", role: "alert", children: error }), tab === 'kinds' && _jsxs(_Fragment, { children: [_jsx("dl", { className: "ako-tiles", children: totals(d).map(([k, v]) => _jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { children: v })] }, k)) }), d.kinds.map((k) => _jsx(Kind, { d: d, k: k, act: settings }, k.kind)), !d.kinds.length && _jsx("p", { className: "ako-quiet", children: "No kind of letter is set up." })] }), tab === 'contacts' && (d.contacts.length ? _jsx("ul", { className: "ako-list", children: d.contacts.map((c) => _jsx(Contact, { c: c, label: label(c.kind), save: record }, c.id)) }) : _jsx("p", { className: "ako-quiet", children: "Nobody yet. The Growth agent looks for them on working days." })), tab === 'words' && _jsxs(_Fragment, { children: [d.kinds.map((k) => _jsx(Words, { k: k, act: settings }, k.kind)), d.stories.map((s) => _jsx(Words, { s: s, act: settings }, s.slug))] })] });
}
export function Outreach({ endpoint = '/api/staff/outreach' }) {
    const [d, setD] = useState(null), [tab, setTab] = useState('kinds'), [error, setError] = useState(''), [said, setSaid] = useState('');
    const ask = useCallback(async (body) => {
        try {
            return await (await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })).json();
        }
        catch {
            return { ok: false, error: 'No connection. Try again.' };
        }
    }, [endpoint]);
    const load = useCallback(async () => { const r = await ask({ action: 'read' }); if (r.ok)
        setD(r.data);
    else
        setError(r.error ?? 'That did not work.'); }, [ask]);
    useEffect(() => { const t = new URLSearchParams(window.location.search).get('tab'); if (TABS.some(([x]) => x === t))
        setTab(t); void load(); }, [load]);
    const act = (action) => async (p, done) => {
        setError('');
        setSaid('');
        const r = await ask({ action, ...p });
        if (!r.ok) {
            setError(r.error ?? 'That did not work.');
            return false;
        }
        setSaid(done);
        await load();
        return true;
    };
    const go = (t) => { setTab(t); setError(''); setSaid(''); window.history.replaceState(null, '', `?tab=${t}`); };
    if (!d)
        return _jsx("div", { className: "ako", children: error ? _jsx("p", { className: "ako-bad", role: "alert", children: error }) : _jsx("p", { className: "ako-quiet", role: "status", children: "Loading" }) });
    return _jsx(OutreachView, { d: d, tab: tab, setTab: go, settings: act('settings'), record: act('record'), said: said, error: error });
}
