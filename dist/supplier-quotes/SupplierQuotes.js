'use client';
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { openPdf, readPages } from "../sign-docs/pdf-view.js";
import { post } from "../sign-docs/post.js";
import { ANSWERS, bestText, CURRENCIES, fillRead, gapText, missing, NEW, priceText, quotePayload, startVals, supplierKey, termLabel, TERMS, totalText } from "./model.js";
import { readQuote } from "./read.js";
// Supplier quotes side by side (reference platform REQ-1340). Nothing here orders or pays: it compares, and a person confirms.
const today = () => new Intl.DateTimeFormat('sv-SE').format(new Date());
const day = (iso) => new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
const kindOf = (words, k) => words.kinds.find(([x]) => x === k)?.[1] ?? 'Other';
/** One save of this page: busy, a refusal in plain words, and the page fresh after it. */
function useSave(words, done) {
    const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState('');
    return { busy, error, setError, async save(body) {
            if (busy)
                return;
            setBusy(true);
            setError('');
            const r = await post(words.api, body);
            setBusy(false);
            if (r.ok)
                done?.();
            else
                setError(r.message);
            router.refresh(); // after a refusal too: somebody else may have changed it
        } };
}
const Said = ({ error }) => (error ? _jsx("p", { role: "alert", className: "sd-bad", children: error }) : null);
const Field = ({ label, children }) => _jsxs("label", { className: "sd-field", children: [label, children] });
/** The keyboard goes into a form that opens, and back to its button when it closes. */
function useFocus(on) {
    const box = useRef(null), back = useRef(null), was = useRef(on);
    useEffect(() => { if (on !== was.current)
        (on ? box.current?.querySelector('input, select, textarea, button') : back.current)?.focus(); was.current = on; }, [on]);
    return { box, back };
}
/** A form that opens in place and closes when it is saved. */
function Open({ label, quiet, children, testId }) {
    const [on, setOn] = useState(false), { box, back } = useFocus(on);
    return on ? _jsxs("div", { ref: box, className: "sq-form", "data-testid": testId && `${testId}-form`, children: [children(() => setOn(false)), _jsx("button", { type: "button", className: "sd-link", onClick: () => setOn(false), children: "Close" })] })
        : _jsx("button", { ref: back, type: "button", className: quiet ? 'sd-link' : 'sd-btn sd-quiet', onClick: () => setOn(true), "data-testid": testId, children: label });
}
// ---------------------------------------------------------------- what we want
/** What we want prices for: new, or changed. `start` opens it filled in, for an order or a job. */
export function QuoteItemForm({ words, item, start, done }) {
    const { busy, error, save } = useSave(words, done), [work, setWork] = useState(item?.work ?? start?.work ?? words.buys === 'work'), [rev] = useState(item?.rev);
    const send = (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), t = (k) => String(f.get(k) ?? '');
        void save({ what: 'item', ...(item ? { id: item.id, rev } : { about_kind: start?.about_kind, about_ref: start?.about_ref }), title: t('title'), spec: t('spec'), work, ...(work ? {} : { quantity: t('quantity') }), requested: f.get('requested') === 'on' });
    };
    return (_jsxs("form", { className: "sd-stack", onSubmit: send, children: [words.buys === 'both' && !item?.quotes.length && _jsxs("div", { className: "sd-tabs", role: "group", "aria-label": "What we need", children: [_jsx("button", { type: "button", "aria-pressed": !work, onClick: () => setWork(false), children: "Something to buy" }), _jsx("button", { type: "button", "aria-pressed": work, onClick: () => setWork(true), children: "Work to be done" })] }), _jsxs("div", { className: "sd-two", children: [_jsx(Field, { label: work ? 'The work' : 'The product', children: _jsx("input", { name: "title", required: true, minLength: 2, maxLength: 200, defaultValue: item?.title ?? start?.title }) }), !work && _jsx(Field, { label: "How many we want", children: _jsx("input", { name: "quantity", type: "number", min: 1, step: 1, inputMode: "numeric", defaultValue: item?.quantity ?? start?.quantity ?? '' }) })] }), _jsx(Field, { label: work ? 'What it includes' : 'What it must be', children: _jsx("textarea", { name: "spec", rows: 2, maxLength: 2000, defaultValue: item?.spec ?? start?.spec ?? '' }) }), _jsxs("label", { className: "sd-check", children: [_jsx("input", { type: "checkbox", name: "requested", defaultChecked: item?.requested ?? true }), _jsx("span", { children: "We asked for this. Leave it empty when a supplier offered it on their own." })] }), _jsx(Said, { error: error }), _jsx("button", { className: "sd-btn", disabled: busy, children: busy ? 'Saving' : item ? 'Save' : 'Add it' })] }));
}
// ---------------------------------------------------------------- one quote
function QuoteForm({ words, item, quote, suppliers, done }) {
    const { busy, error, setError, save } = useSave(words, done), id = useId();
    const [base] = useState(() => startVals(quote)), [rev] = useState(quote?.rev), [v, setV] = useState(base), [asked, setAsked] = useState(quote?.asked ?? []), [text, setText] = useState(''), [file, setFile] = useState(null);
    const [reading, setReading] = useState(false), [notes, setNotes] = useState([]), touched = useRef(new Set());
    const set = (k, x) => { touched.current.add(k); setV((o) => ({ ...o, [k]: x })); };
    const bind = (k) => ({ value: v[k] ?? '', onChange: (e) => set(k, e.target.value) });
    const read = (t) => { const r = readQuote(t, { today: today(), suppliers, work: item.work }); setV((o) => fillRead(o, r, suppliers, touched.current, base)); setNotes(r.problems); };
    async function pick(f) {
        if (!f)
            return;
        setFile(f);
        setNotes([]);
        setError('');
        if (f.type !== 'application/pdf') {
            setNotes(['The picture is kept with the quote. Type the price from it.']);
            return;
        }
        setReading(true);
        try {
            const pages = await readPages(await openPdf(f)), rows = [];
            for (const p of pages) {
                const at = new Map();
                for (const i of p.items) {
                    const y = [...at.keys()].find((k) => Math.abs(k - i.y) < 3) ?? i.y;
                    at.set(y, [...(at.get(y) ?? []), i]);
                }
                rows.push(...[...at].sort(([a], [b]) => b - a).map(([, l]) => l.sort((a, b) => a.x - b.x).map((i) => i.str).join(' ')));
            }
            const t = rows.join('\n').slice(0, 20000);
            if (t.trim().length < 20)
                setNotes(['This PDF is a picture, so nothing was read. It is kept with the quote: type the price from it.']);
            else {
                setText(t);
                read(t);
            }
        }
        catch {
            setNotes(['The PDF was not read. It is kept with the quote: type the price from it.']);
        }
        finally {
            setReading(false);
        }
    }
    const send = (e) => {
        e.preventDefault();
        const p = quotePayload(v, { item: item.id, quote: quote?.id ?? null, rev, asked, work: item.work, source: text });
        if (quote && !text)
            delete p.source_text;
        if (!file) {
            void save({ what: 'quote', ...p });
            return;
        }
        const f = new FormData();
        f.set('quote', JSON.stringify(p));
        f.set('file', file);
        void save(f);
    };
    const empty = missing(v, item.work), kinds = words.kinds.map(([k, l]) => [k, l, suppliers.filter((s) => s.kind === k)]).filter(([, , l]) => l.length), rest = suppliers.filter((s) => !words.kinds.some(([k]) => k === s.kind));
    return (_jsxs("form", { className: "sd-stack", onSubmit: send, "data-testid": "quote-form", children: [_jsxs("div", { className: "sd-two", children: [_jsx(Field, { label: "Their file, PDF or picture", children: _jsx("input", { type: "file", accept: "application/pdf,image/jpeg,image/png", onChange: (e) => void pick(e.target.files?.[0]) }) }), _jsxs("div", { className: "sd-field", children: [_jsx("label", { htmlFor: `${id}t`, children: "Or paste their email or chat" }), _jsx("textarea", { id: `${id}t`, rows: 2, maxLength: 20000, value: text, onChange: (e) => setText(e.target.value) }), _jsx("button", { type: "button", className: "sd-link", disabled: !text.trim() || reading, onClick: () => read(text), children: reading ? 'Reading' : 'Fill in the form from it' })] })] }), notes.length > 0 && _jsx("ul", { className: "sd-wrong", role: "status", children: notes.map((n) => _jsx("li", { children: n }, n)) }), quote ? _jsx("p", { children: _jsx("strong", { children: quote.supplier }) }) : (_jsxs("div", { className: "sd-two", children: [_jsx(Field, { label: "Supplier", children: _jsxs("select", { required: true, ...bind('supplier'), children: [_jsx("option", { value: "", children: "Choose" }), kinds.map(([k, l, list]) => _jsx("optgroup", { label: l, children: list.map((s) => _jsx("option", { value: supplierKey(s), children: s.name }, supplierKey(s))) }, k)), rest.length > 0 && _jsx("optgroup", { label: "Other", children: rest.map((s) => _jsx("option", { value: supplierKey(s), children: s.name }, supplierKey(s))) }), _jsx("option", { value: NEW, children: "A new supplier" })] }) }), v.supplier === NEW && _jsxs(_Fragment, { children: [_jsx(Field, { label: "Their name", children: _jsx("input", { required: true, minLength: 2, maxLength: 160, ...bind('name') }) }), _jsx(Field, { label: "Kind of supplier", children: _jsxs("select", { required: true, ...bind('kind'), children: [_jsx("option", { value: "", children: "Choose" }), words.kinds.map(([k, l]) => _jsx("option", { value: k, children: l }, k)), _jsx("option", { value: "other", children: "Other" })] }) })] })] })), _jsxs("div", { className: "sd-two", children: [_jsx(Field, { label: item.work ? 'Price for the whole job, before tax' : 'Price for one, before tax', children: _jsx("input", { inputMode: "decimal", type: "number", min: 0, step: "any", ...bind('unit_price') }) }), _jsx(Field, { label: "Currency", children: _jsxs("select", { required: !!v.unit_price, ...bind('currency'), children: [_jsx("option", { value: "", children: "Choose" }), [...new Set([...(words.currencies ?? CURRENCIES), ...(v.currency ? [v.currency] : [])])].map((c) => _jsx("option", { children: c }, c))] }) }), !item.work && _jsx(Field, { label: "What the price includes", children: _jsxs("select", { ...bind('price_terms'), children: [_jsx("option", { value: "", children: "Not said" }), TERMS.map(([k, l]) => _jsx("option", { value: k, children: l }, k))] }) }), !item.work && _jsx(Field, { label: "Smallest order", children: _jsx("input", { type: "number", min: 1, step: 1, inputMode: "numeric", ...bind('moq') }) }), _jsx(Field, { label: "How long it takes", children: _jsx("input", { maxLength: 200, ...bind('lead_time') }) }), _jsx(Field, { label: "Day of the quote", children: _jsx("input", { type: "date", ...bind('quoted_on') }) }), _jsx(Field, { label: "Price holds until", children: _jsx("input", { type: "date", ...bind('valid_until') }) }), !item.work && _jsxs(_Fragment, { children: [_jsx(Field, { label: "Shipping", children: _jsx("input", { maxLength: 500, ...bind('shipping') }) }), _jsx(Field, { label: "Samples", children: _jsx("input", { maxLength: 500, ...bind('samples') }) })] }), _jsx(Field, { label: "Takes a card", children: _jsx("select", { ...bind('card'), children: ANSWERS.map(([k, l]) => _jsx("option", { value: k, children: l }, k)) }) }), _jsx(Field, { label: "Other ways to pay", children: _jsx("input", { maxLength: 300, ...bind('other_payment') }) }), _jsx(Field, { label: "Link", children: _jsx("input", { type: "url", maxLength: 1000, placeholder: "https://", ...bind('link') }) })] }), _jsx(Field, { label: "Notes", children: _jsx("textarea", { rows: 2, maxLength: 2000, ...bind('notes') }) }), empty.length > 0 && _jsxs("fieldset", { className: "sq-asked", children: [_jsx("legend", { children: "Asked them, no answer yet" }), empty.map(([k, l]) => _jsxs("label", { className: "sd-check", children: [_jsx("input", { type: "checkbox", checked: asked.includes(k), onChange: (e) => setAsked((a) => (e.target.checked ? [...a, k] : a.filter((x) => x !== k))) }), _jsx("span", { children: l })] }, k))] }), _jsx(Said, { error: error }), _jsx("button", { className: "sd-btn", disabled: busy || reading, children: busy ? 'Saving' : 'Save the quote' })] }));
}
function Confirm({ words, item, q, done }) {
    const { busy, error, save } = useSave(words, done);
    return _jsxs("div", { className: "sd-stack", children: [_jsxs("p", { children: [q.supplier, ": ", _jsx("strong", { children: priceText(q) }), q.price_terms && !item.work ? ` (${termLabel(q.price_terms)})` : '', ". Check it against their message first."] }), _jsx(Said, { error: error }), _jsx("button", { type: "button", className: "sd-btn", disabled: busy, onClick: () => void save({ what: 'confirm', id: q.id, unit_price: q.unit_price, currency: q.currency, price_terms: q.price_terms, moq: q.moq }), children: "The price is right" })] });
}
function Aside({ words, q, done }) {
    const { busy, error, save } = useSave(words, done), [why, setWhy] = useState('');
    return _jsxs("form", { className: "sd-stack", onSubmit: (e) => { e.preventDefault(); void save({ what: 'aside', id: q.id, why }); }, children: [_jsx(Field, { label: "Why", children: _jsx("input", { required: true, maxLength: 300, value: why, onChange: (e) => setWhy(e.target.value) }) }), _jsx(Said, { error: error }), _jsx("button", { className: "sd-btn", disabled: busy, children: "Set it aside" })] });
}
// ---------------------------------------------------------------- the comparison
function Row({ words, item, q, suppliers }) {
    const [form, setForm] = useState(''), edit = useRef(null), close = () => { setForm(''); edit.current?.focus(); };
    const link = q.link ?? q.supplier_url, total = item.work ? null : totalText(q, item.quantity), gap = (k) => _jsx("span", { className: "sd-small", children: gapText(q, k) });
    return (_jsxs(_Fragment, { children: [_jsxs("tr", { "data-testid": "quote-row", "data-best": q.best || undefined, children: [_jsxs("td", { children: [_jsx("strong", { children: q.supplier }), " ", _jsx("span", { className: "sd-small", children: kindOf(words, q.kind) }), link && _jsxs(_Fragment, { children: [" ", _jsx("a", { href: link, target: "_blank", rel: "noopener noreferrer", "aria-label": `Open the page of ${q.supplier}`, children: "Open" })] })] }), _jsx("td", { "data-label": "Price", children: q.unit_price === null ? gap('unit_price') : _jsxs(_Fragment, { children: [_jsx("strong", { children: priceText(q) }), !item.work && _jsxs("span", { className: "sd-small", children: [" ", q.price_terms ? termLabel(q.price_terms) : gapText(q, 'price_terms')] }), total && _jsx("span", { className: "sq-line sd-small", children: total }), _jsxs("span", { className: "sq-line", children: [q.best && _jsx("span", { className: "sd-state", "data-state": "signed", children: bestText(q, item) }), " ", !q.verified && _jsx("span", { className: "sd-state", "data-state": "part", children: "To confirm" }), " ", q.ended && _jsxs("span", { className: "sd-state", "data-state": "expired", children: ["Price ended ", day(q.valid_until)] })] })] }) }), !item.work && _jsx("td", { "data-label": "Smallest order", children: q.moq?.toLocaleString('en-CA') ?? gap('moq') }), _jsx("td", { "data-label": "How long", children: q.lead_time ?? gap('lead_time') }), !item.work && _jsx("td", { "data-label": "Shipping", children: q.shipping ?? gap('shipping') }), _jsx("td", { "data-label": "Pay by", children: [q.card === 'yes' ? 'Card' : q.card === 'no' ? 'No card' : '', q.other_payment].filter(Boolean).join(', ') || _jsx("span", { className: "sd-small", children: q.card === 'no_answer' ? 'No answer yet' : 'Not asked' }) }), _jsx("td", { children: _jsxs("div", { className: "sd-row", children: [!q.verified && q.unit_price !== null && _jsx("button", { type: "button", className: "sd-btn sd-quiet", "aria-expanded": form === 'confirm', "aria-label": `Confirm the price of ${q.supplier}`, onClick: () => setForm(form === 'confirm' ? '' : 'confirm'), children: "Confirm" }), q.file && _jsx("a", { href: `${words.api}?file=${q.id}`, target: "_blank", rel: "noopener", "aria-label": `File of ${q.supplier}`, children: "File" }), _jsx("button", { ref: edit, type: "button", className: "sd-link", "aria-expanded": form === 'edit', "aria-label": `Edit the quote of ${q.supplier}`, onClick: () => setForm(form === 'edit' ? '' : 'edit'), children: "Edit" }), _jsx("button", { type: "button", className: "sd-link", "aria-expanded": form === 'aside', "aria-label": `Set aside the quote of ${q.supplier}`, onClick: () => setForm(form === 'aside' ? '' : 'aside'), children: "Set aside" })] }) })] }), (form || q.notes) && _jsx("tr", { className: "sq-under", children: _jsxs("td", { colSpan: item.work ? 5 : 7, children: [q.notes && _jsx("p", { className: "sd-note", children: q.notes }), form === 'edit' && _jsx(QuoteForm, { words: words, item: item, quote: q, suppliers: suppliers, done: close }), form === 'confirm' && _jsx(Confirm, { words: words, item: item, q: q, done: close }), form === 'aside' && _jsx(Aside, { words: words, q: q, done: close })] }) })] }));
}
function Item({ words, item, suppliers }) {
    const { busy, error, save } = useSave(words);
    return (_jsxs("section", { className: "sd-card", "aria-label": item.title, "data-testid": "quote-item", children: [_jsxs("div", { className: "sd-row", children: [_jsx("h2", { children: item.title }), !item.work && item.quantity !== null && _jsxs("span", { className: "sd-small", children: [item.quantity.toLocaleString('en-CA'), " wanted"] }), item.needs_quote && _jsx("span", { className: "sd-state", "data-state": "expired", children: "No price yet" }), item.about && _jsx("a", { href: item.about.href, children: item.about.label })] }), item.spec && _jsx("p", { className: "sd-note sd-break", children: item.spec }), item.quotes.length > 0 ? _jsx("div", { className: "sd-tablebox", children: _jsxs("table", { className: "sd-table sq-table", "aria-label": `Quotes for ${item.title}`, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Supplier" }), _jsx("th", { scope: "col", children: "Price" }), !item.work && _jsx("th", { scope: "col", children: "Smallest order" }), _jsx("th", { scope: "col", children: "How long" }), !item.work && _jsx("th", { scope: "col", children: "Shipping" }), _jsx("th", { scope: "col", children: "Pay by" }), _jsx("th", { scope: "col", children: _jsx("span", { className: "sq-hide", children: "What to do" }) })] }) }), _jsx("tbody", { children: item.quotes.map((q) => _jsx(Row, { words: words, item: item, q: q, suppliers: suppliers }, q.id)) })] }) }) : _jsx("p", { className: "sd-note", children: "No quote yet." }), _jsx(Said, { error: error }), _jsxs("div", { className: "sd-row", children: [!item.closed && _jsx(Open, { label: "Add a quote", testId: "quote-add", children: (close) => _jsx(QuoteForm, { words: words, item: item, quote: null, suppliers: suppliers, done: close }) }), _jsx(Open, { label: "Edit", quiet: true, children: (close) => _jsx(QuoteItemForm, { words: words, item: item, done: close }) }), _jsx("button", { type: "button", className: "sd-link", disabled: busy, onClick: () => void save({ what: 'item', id: item.id, closed: !item.closed }), children: item.closed ? 'Open it again' : item.work ? 'Decided or dropped' : 'Bought or dropped' })] })] }));
}
function SupplierForm({ words, s, done }) {
    const { busy, error, save } = useSave(words, done), [rev] = useState(s?.rev);
    const send = (e) => { e.preventDefault(); void save({ what: 'supplier', ...(s ? (s.id ? { id: s.id, rev } : { ref: s.ref }) : {}), ...Object.fromEntries(new FormData(e.currentTarget)), ...(s?.ref ? { kind: s.kind } : {}) }); };
    const f = (name, label, type = 'text', max = 300) => _jsx(Field, { label: label, children: _jsx("input", { name: name, type: type, maxLength: type === 'date' ? undefined : max, defaultValue: String(s?.[name] ?? ''), required: name === 'name' }) });
    return (_jsxs("form", { className: "sd-stack", onSubmit: send, children: [_jsxs("div", { className: "sd-two", children: [f('name', 'Name', 'text', 160), !s?.ref && _jsx(Field, { label: "Kind of supplier", children: _jsxs("select", { name: "kind", required: true, defaultValue: s?.kind ?? '', children: [_jsx("option", { value: "", children: "Choose" }), words.kinds.map(([k, l]) => _jsx("option", { value: k, children: l }, k)), _jsx("option", { value: "other", children: "Other" })] }) }), f('contact_name', 'Contact', 'text', 160), f('contact_email', 'Email', 'email'), f('contact_phone', 'Phone', 'tel', 60), f('url', 'Website', 'url', 1000), _jsx(Field, { label: "Takes a card", children: _jsx("select", { name: "card", defaultValue: s?.card ?? 'not_asked', children: ANSWERS.map(([k, l]) => _jsx("option", { value: k, children: l }, k)) }) }), f('other_payment', 'Other ways to pay'), f('next_action', 'Next step'), f('next_action_on', 'On', 'date')] }), _jsx(Field, { label: "Notes", children: _jsx("textarea", { name: "notes", rows: 2, maxLength: 2000, defaultValue: s?.notes ?? '' }) }), _jsx(Said, { error: error }), _jsx("button", { className: "sd-btn", disabled: busy, children: busy ? 'Saving' : 'Save' })] }));
}
function Suppliers({ words, rows }) {
    return (_jsxs("div", { className: "sd-stack", children: [_jsx(Open, { label: "Add a supplier", testId: "supplier-add", children: (close) => _jsx(SupplierForm, { words: words, done: close }) }), rows.length ? _jsx("ul", { className: "sd-card sd-list", "aria-label": "Suppliers", children: rows.map((s) => (_jsxs("li", { children: [_jsxs("span", { children: [_jsx("strong", { children: s.name }), " ", _jsxs("span", { className: "sd-small", children: [kindOf(words, s.kind), ", ", s.quotes, " quote", s.quotes === 1 ? '' : 's'] })] }), _jsxs("span", { className: "sd-note sd-break", children: [[s.contact_name, s.contact_email, s.contact_phone].filter(Boolean).join(', ') || 'No contact yet', s.next_action ? `. Next: ${s.next_action}${s.next_action_on ? `, ${day(s.next_action_on)}` : ''}` : ''] }), _jsx(Open, { label: _jsxs(_Fragment, { children: ["Edit", _jsxs("span", { className: "sq-hide", children: [" ", s.name] })] }), quiet: true, children: (close) => _jsx(SupplierForm, { words: words, s: s, done: close }) })] }, supplierKey(s)))) }) : _jsx("p", { className: "sd-card sd-note", children: "No supplier yet." })] }));
}
/** The whole page: what we asked for, side by side; what was offered unasked; what is closed; the suppliers. */
export function SupplierQuotes({ board, words, start }) {
    const [tab, setTab] = useState('compare'), [adding, setAdding] = useState(!!start), { box, back } = useFocus(adding);
    const open = board.items.filter((i) => !i.closed), asked = open.filter((i) => i.requested), offered = open.filter((i) => !i.requested), closed = board.items.filter((i) => i.closed);
    const list = (rows) => rows.map((i) => _jsx(Item, { words: words, item: i, suppliers: board.suppliers }, i.id));
    return (_jsxs("div", { className: "sd sd-stack", "data-testid": "supplier-quotes", children: [_jsxs("div", { className: "sd-tabs", role: "group", "aria-label": "Show", children: [_jsx("button", { type: "button", "aria-pressed": tab === 'compare', onClick: () => setTab('compare'), children: "Compare" }), _jsxs("button", { type: "button", "aria-pressed": tab === 'suppliers', onClick: () => setTab('suppliers'), children: ["Suppliers (", board.suppliers.length, ")"] })] }), tab === 'suppliers' ? _jsx(Suppliers, { words: words, rows: board.suppliers }) : _jsxs(_Fragment, { children: [adding ? _jsx("div", { ref: box, children: _jsxs("section", { className: "sd-card sd-now", "aria-label": "What we want prices for", children: [_jsx("h2", { children: "What we want prices for" }), _jsx(QuoteItemForm, { words: words, start: start, done: () => setAdding(false) }), _jsx("button", { type: "button", className: "sd-link", onClick: () => setAdding(false), children: "Close" })] }) })
                        : _jsx("button", { ref: back, type: "button", className: "sd-btn", onClick: () => setAdding(true), "data-testid": "item-add", children: "Compare prices for something new" }), list(asked), !asked.length && !adding && _jsx("p", { className: "sd-card sd-note", children: "Nothing to compare yet. Add what you want prices for, then each supplier's quote." }), offered.length > 0 && _jsxs(_Fragment, { children: [_jsx("h2", { children: "Offered to us, not asked for" }), list(offered)] }), closed.length > 0 && _jsxs("details", { className: "sd-more", children: [_jsxs("summary", { children: [words.buys === 'products' ? 'Bought' : 'Decided', " or dropped (", closed.length, ")"] }), _jsx("div", { className: "sd-stack", children: list(closed) })] })] })] }));
}
