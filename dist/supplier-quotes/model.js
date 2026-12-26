/** The currency is never filled in for the person: "$" can be Canadian or US. */
export const CURRENCIES = ['CAD', 'USD', 'CNY', 'EUR', 'GBP', 'HKD'];
export const TERMS = [['ddp', 'Delivered to us (DDP)'], ['exw', 'We pick it up (EXW)'], ['fob', 'To the ship (FOB)'], ['cif', 'To our port (CIF)'], ['all_in', 'Everything included'], ['other', 'Something else']];
export const termLabel = (t) => TERMS.find(([k]) => k === t)?.[1] ?? t;
export const ANSWERS = [['not_asked', 'Not asked'], ['no_answer', 'No answer'], ['yes', 'Yes'], ['no', 'No']];
const ASKABLE = [['unit_price', 'Price'], ['price_terms', 'What it includes'], ['moq', 'Smallest order'], ['shipping', 'Shipping'], ['lead_time', 'How long it takes'], ['samples', 'Samples']];
/** What a quote can be missing: a piece of work has a price and a time only. */
export const askable = (work) => (work ? ASKABLE.filter(([k]) => k === 'unit_price' || k === 'lead_time') : ASKABLE);
export const gapText = (q, k) => (q.asked.includes(k) ? 'No answer yet' : 'Not asked');
const money = (n, currency, most = 2) => `${currency} ${n.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: most })}`;
/** The price as quoted, in its own currency (never converted). */
export const priceText = (q) => (q.unit_price === null ? null : money(q.unit_price, q.currency, 4));
/** What we want at this price; the smallest order when that is more. Null when we have not said how many. */
export function totalText(q, wanted) {
    if (q.unit_price === null || !wanted)
        return null;
    const n = Math.max(wanted, q.moq ?? 0);
    return `${money(Math.round(q.unit_price * n * 100) / 100, q.currency)} for ${n.toLocaleString('en-CA')}`;
}
/** The mark of the lowest price; when the smallest order or our number is not known the mark says what is. */
export const bestText = (q, i) => (i.work ? 'Lowest price' : q.moq === null ? 'Lowest price, smallest order not known' : i.quantity === null ? `Lowest price from ${q.moq.toLocaleString('en-CA')} pieces` : 'Lowest price');
export const NEW = 'new';
const FIELDS = ['unit_price', 'currency', 'price_terms', 'moq', 'quoted_on', 'valid_until', 'lead_time', 'shipping', 'samples', 'other_payment', 'link', 'notes'];
/** The form as it opens: empty, or on a quote to change. */
export const startVals = (q) => ({ supplier: q ? q.supplier_id : '', name: '', kind: '', card: q?.card ?? 'not_asked', ...Object.fromEntries(FIELDS.map((k) => [k, q?.[k] === null || q?.[k] === undefined ? '' : String(q[k])])) });
/** A supplier in the select: its row, or one of the business's own that has no row yet. */
export const supplierKey = (s) => s.id ?? `${s.kind}:${s.ref}`;
/** What was read, into the fields the person has not typed in. `base`: the form as it opened, so nothing stays from a message read
 *  before; a new price never stands beside the currency, terms or smallest order of an old one. */
export function fillRead(v, r, suppliers, touched, base) {
    const n = Object.fromEntries(Object.entries({ ...base, ...v }).map(([k, x]) => [k, touched.has(k) ? x : (base[k] ?? '')]));
    if (r.priced)
        for (const k of ['unit_price', 'currency', 'price_terms', 'moq', 'valid_until'])
            if (!touched.has(k))
                n[k] = '';
    if (r.supplier && !touched.has('supplier')) {
        const known = suppliers.filter((s) => s.name.toLowerCase() === r.supplier.toLowerCase());
        if (known.length === 1)
            n.supplier = supplierKey(known[0]);
        else {
            n.supplier = NEW;
            n.name = r.supplier;
        }
    }
    for (const k of ['unit_price', 'currency', 'price_terms', 'moq', 'quoted_on', 'lead_time', 'shipping', 'samples', 'card', 'other_payment', 'link'])
        if (r[k] !== null && !touched.has(k))
            n[k] = String(r[k]);
    return n;
}
/** The fields still empty: each can be marked as asked. */
export const missing = (v, work) => askable(work).filter(([k]) => !(v[k] ?? '').trim());
/** What is sent to save. */
export function quotePayload(v, o) {
    const { supplier = '', name, kind, ...rest } = v, own = supplier.includes(':') ? supplier.split(':') : null;
    return { ...rest, ...(rest.unit_price?.trim() ? {} : { currency: '' }), asked: o.asked.filter((k) => missing(v, o.work).some(([m]) => m === k)), source_text: o.source, item_id: o.item,
        ...(o.quote ? { id: o.quote, rev: o.rev } : own ? { kind: own[0], ref: own[1] } : supplier === NEW ? { supplier: name, kind } : { supplier_id: supplier }) };
}
