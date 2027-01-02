/** The key that lists the filters whose "has not told us" places are kept in the list. */
export const OPEN = 'open';
/** The order of a list, in the same words on every brand (REQ-129). The first is what a list shows by itself: sql/feed-order.sql.tmpl. */
export const SORT_WORDS = { near: 'Nearest first', low: 'Price: low to high', high: 'Price: high to low', new: 'Newest first' };
export const keysOf = (f) => ('keys' in f ? [...f.keys] : [f.key]);
export const chosen = (s, key) => (s[key] ? s[key].split(',') : []);
/** Reads the keys a brand knows out of an address. Repeated keys (a plain form sends them so) become one list. */
export function readState(keys, params) {
    const out = {};
    for (const k of [...keys, OPEN, 'sort', 'page']) {
        const raw = params instanceof URLSearchParams ? params.getAll(k) : [params[k] ?? []].flat();
        const v = [...new Set(raw.flatMap((x) => (raw.length > 1 ? x.split(',') : [x])).map((x) => x.trim()).filter(Boolean))].join(',').slice(0, 300);
        if (v && !(k === 'page' && !/^[1-9]\d{0,3}$/.test(v)) && !(k === 'page' && v === '1'))
            out[k] = v;
    }
    return out;
}
/** A changed search: empty values go, and it starts at the first page again unless the page itself changed. */
export function change(s, patch) {
    const next = { ...s, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? ''])) };
    if (!('page' in patch))
        delete next.page;
    for (const k of Object.keys(next))
        if (!next[k] || (k === 'page' && next[k] === '1'))
            delete next[k];
    return next;
}
/** A new choice for a `one` filter: what hangs on the old choice goes with it. */
export const choose = (f, s, value) => change(s, { ...Object.fromEntries((f.resets ?? []).map((k) => [k, ''])), [f.key]: value });
export const toggle = (s, key, value) => {
    const all = chosen(s, key);
    return change(s, { [key]: (all.includes(value) ? all.filter((x) => x !== value) : [...all, value]).join(',') });
};
export function hrefOf(path, s) {
    const q = new URLSearchParams(Object.entries(s).filter(([, v]) => v)).toString().replace(/%2C/g, ',');
    return q ? `${path}?${q}` : path;
}
/** The same search without one filter (and without its "not told" places). */
export const without = (f, s) => change(s, { ...Object.fromEntries([...keysOf(f), ...('resets' in f ? f.resets ?? [] : [])].map((k) => [k, ''])), [OPEN]: chosen(s, OPEN).filter((x) => x !== f.key).join(',') });
export const isOn = (f, s) => keysOf(f).some((k) => !!s[k]);
/** The filters in use as words, each with the search that is left when it goes. */
export function inUse(filters, s) {
    return filters.flatMap((f) => {
        if (!isOn(f, s))
            return [];
        if (f.kind === 'many')
            return chosen(s, f.key).map((v) => { const next = toggle(s, f.key, v); return { id: `${f.key}:${v}`, label: f.options.find((o) => o.value === v)?.label ?? v, next: next[f.key] ? next : without(f, s) }; });
        const next = without(f, s);
        if (f.kind === 'one')
            return [{ id: f.key, label: `${f.label}: ${f.options.find((o) => o.value === s[f.key])?.label ?? s[f.key]}`, next }];
        if (f.kind === 'flag')
            return [{ id: f.key, label: f.label, next }];
        if (f.kind === 'text')
            return [{ id: f.key, label: `"${s[f.key]}"`, next }];
        const [a, b] = f.keys.map((k) => s[k]);
        return [{ id: f.key, label: `${f.label}: ${a && b ? `${a} to ${b}` : a ? `from ${a}` : `up to ${b}`}`, next }];
    });
}
/** The search with every filter gone; the order stays. */
export const cleared = (s) => (s.sort ? { sort: s.sort } : {});
/** Page numbers to link: the first, the last and those around this one; 0 stands for a gap. */
export function pageList(page, pages) {
    const want = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    return want.flatMap((n, i) => (i && n - want[i - 1] > 1 ? [0, n] : [n]));
}
/** Choices worth showing: with something behind them, or chosen now. */
export const live = (options, on) => options.filter((o) => o.n !== 0 || on.includes(o.value));
export const count = (n, [one, many]) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;
/** The line under a filter about the ones that never said. */
export const untoldLine = (n, on) => (on ? `Also show the ${n.toLocaleString('en-CA')} that ${n === 1 ? 'has' : 'have'} not told us` : `${n.toLocaleString('en-CA')} ${n === 1 ? 'has' : 'have'} not told us`);
