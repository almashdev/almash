import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import Link from "./Link.js";
import { money, when } from "./format.js";
import { sortFields, sortOptions, valuesOf } from "../sort/sort.js";
import { SortedBody, SortSelect } from "./SortTable.js";
export function Table({ cols, rows, empty = 'Nothing here yet.', caption, rowKey, testId, defaultSort, sort = true }) {
    if (!rows.length)
        return _jsx("p", { className: "ad-empty", "data-testid": testId ? `${testId}-empty` : undefined, children: empty });
    // r43: Newest first / Oldest first / Recently active / A to Z, for every list that has a date to order by, in ?sort=
    const fields = sort && rows.length > 1 ? sortFields(rows) : null;
    const options = fields ? sortOptions(fields) : [];
    const items = options.length && fields ? rows.map((r, i) => ({ k: rowKey ? rowKey(r, i) : String(r.id ?? i), v: valuesOf(r, fields), node: (_jsx("tr", { role: "row", children: cols.map((c) => _jsx("td", { role: "cell", "data-label": c.label, className: [c.num ? 'num' : '', c.className ?? ''].join(' ').trim() || undefined, children: c.render ? c.render(r) : fmt(r[c.key]) }, c.key)) })) })) : null;
    return (_jsxs(_Fragment, { children: [items && _jsx("div", { className: "ad-sortbar", children: _jsx(SortSelect, { options: options, def: defaultSort ?? null }) }), _jsx("div", { className: "table-scroll ad-scroll", tabIndex: 0, role: "region", "aria-label": caption ?? 'Table', children: _jsxs("table", { className: "ad-table ad-table--dense ad-table--cards", role: "table", "data-testid": testId, children: [caption && _jsx("caption", { className: "vh", children: caption }), _jsx("thead", { role: "rowgroup", children: _jsx("tr", { role: "row", children: cols.map((c) => _jsx("th", { role: "columnheader", scope: "col", className: c.num ? 'num' : undefined, children: c.label }, c.key)) }) }), items ? _jsx(SortedBody, { items: items, def: defaultSort ?? null }) : _jsx("tbody", { role: "rowgroup", children: rows.map((r, i) => (_jsx("tr", { role: "row", children: cols.map((c) => _jsx("td", { role: "cell", "data-label": c.label, className: [c.num ? 'num' : '', c.className ?? ''].join(' ').trim() || undefined, children: c.render ? c.render(r) : fmt(r[c.key]) }, c.key)) }, rowKey ? rowKey(r, i) : String(r.id ?? i)))) })] }) })] }));
}
export function fmt(v) {
    if (v === null || v === undefined || v === '')
        return _jsx("span", { className: "muted", children: "none" });
    if (typeof v === 'boolean')
        return v ? 'Yes' : 'No';
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v))
        return when(v);
    if (typeof v === 'object')
        return _jsx("span", { className: "pt-mono", children: JSON.stringify(v) });
    return String(v);
}
export const $ = (c) => (c === null || c === undefined ? '' : money(Number(c), { cents: true }));
export const t = (iso) => (typeof iso === 'string' ? when(iso) : '');
export const d = (iso) => (typeof iso === 'string' ? when(iso.length === 10 ? `${iso}T12:00:00Z` : iso, false) : '');
export const label = (s) => (typeof s === 'string' ? s.replace(/_/g, ' ') : '');
/** 0324: waits in one humane format everywhere ("6 days", "3 h", "12 min") */
export { waitWords as ago } from "./wait-words.js";
/** Status words to badge tones. Generic defaults; a business adds its own with registerTones(). */
const TONE = {
    new: 'ad-b--wait', open: 'ad-b--wait', draft: 'ad-b--wait', requested: 'ad-b--wait',
    pending: 'ad-b--amber', pending_approval: 'ad-b--amber', sent: 'ad-b--amber', needs_review: 'ad-b--amber', waiting: 'ad-b--amber',
    active: 'ad-b--dark', confirmed: 'ad-b--dark', paid: 'ad-b--dark', approved: 'ad-b--dark', succeeded: 'ad-b--dark', published: 'ad-b--dark',
    failed: 'ad-b--red', refused: 'ad-b--red', overdue: 'ad-b--red', urgent: 'ad-b--red',
    returned: 'ad-b--grey',
    done: 'ad-b--light', closed: 'ad-b--light', cancelled: 'ad-b--light', expired: 'ad-b--light', declined: 'ad-b--light', hidden: 'ad-b--light'
};
export function registerTones(more) { Object.assign(TONE, more); }
export function Badge({ s, children }) {
    const text = label(s);
    return _jsx("span", { className: `ad-b ${TONE[s] ?? ''}`, "data-status": s, children: children ?? (text.charAt(0).toUpperCase() + text.slice(1)) });
}
export function Tabs({ items, current, label: aria = 'Sections' }) {
    return (_jsx("nav", { className: "ad-tabs", "aria-label": aria, children: items.map(([href, text, n]) => (_jsxs(Link, { prefetch: false, scroll: false, href: href, "aria-current": href === current ? 'page' : undefined, children: [text, n ? _jsx("span", { className: "pt__count", children: n }) : null] }, href))) }));
}
export function Tiles({ items }) {
    return (_jsx("div", { className: "ad-tiles", children: items.map((i) => {
            const body = _jsxs(_Fragment, { children: [_jsx("span", { className: "ad-tile__k", children: i.k }), _jsx("b", { className: "ad-tile__v", children: i.v }), i.sub ? _jsx("span", { className: "ad-tile__s", children: i.sub }) : null] });
            return i.href ? _jsx(Link, { prefetch: false, href: i.href, className: `ad-tile${i.warn ? ' is-warn' : ''}`, children: body }, i.k) : _jsx("div", { className: `ad-tile${i.warn ? ' is-warn' : ''}`, children: body }, i.k);
        }) }));
}
export function Card({ title, children, aside, id, testId, tone }) {
    const hid = id ?? (typeof title === 'string' ? `c-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);
    return (_jsxs("section", { className: `pt-card ad-card${tone === 'next' ? ' pt-card--next' : tone === 'warn' ? ' ad-card--warn' : ''}`, "aria-labelledby": hid, "data-testid": testId, children: [_jsxs("div", { className: "pt-card__head", children: [_jsx("h2", { className: "d4", id: hid, children: title }), aside] }), children] }));
}
/** The page header: kicker, title, what the page is for in one line (purpose), then the page's actions. */
export function PageHead({ title, kicker, purpose, children }) {
    return (_jsxs("header", { className: "ad-head", children: [_jsxs("div", { className: "ad-head__text", children: [kicker && _jsx("p", { className: "pt-kicker", children: kicker }), _jsx("h1", { className: "d3", children: title }), purpose && _jsx("p", { className: "small muted ad-head__purpose", children: purpose })] }), children && _jsx("div", { className: "ad-head__actions", children: children })] }));
}
export function Kv({ rows }) {
    return _jsx("dl", { className: "pt-dl ad-kv", children: rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => _jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { children: v })] }, k)) });
}
/** Filter links that keep the rest of the query string. */
export function Filters({ base, name, value, options, sp }) {
    const href = (v) => {
        // a base may carry its own query (?tab=...): merged, never appended as a second "?" (the hiring filters, 0173)
        const [path = base, own = ''] = base.split('?');
        const q = new URLSearchParams(Object.entries(sp ?? {}).filter(([k, x]) => k !== name && x));
        for (const [k, x] of new URLSearchParams(own))
            q.set(k, x);
        if (v)
            q.set(name, v);
        const s = q.toString();
        return s ? `${path}?${s}` : path;
    };
    return (_jsx("nav", { className: "ad-filters", "aria-label": `Filter by ${name.replace(/_/g, ' ')}`, children: options.map(([v, l]) => _jsx(Link, { prefetch: false, scroll: false, href: href(v), "aria-current": value === v ? 'page' : undefined, children: l }, v || 'all')) }));
}
export function Search({ action, value, placeholder = 'Search' }) {
    return (
    // an action with its own query (a merged page's tab, r27) keeps it: a GET form drops the action's query
    _jsxs("form", { className: "ad-search", action: action.split('?')[0], role: "search", children: [[...new URLSearchParams(action.split('?')[1] ?? '')].map(([k, v]) => _jsx("input", { type: "hidden", name: k, value: v }, k)), _jsx("label", { className: "vh", htmlFor: "ad-q", children: placeholder }), _jsx("input", { className: "input", id: "ad-q", name: "q", type: "search", defaultValue: value, placeholder: placeholder, "data-shortcut": "/" }), _jsx("button", { className: "btn btn--ghost btn--sm", type: "submit", children: "Search" })] }));
}
/** Filters past the first row, folded (portal cleanup, October 23, 2026): open by itself when one of them is in use. */
export function MoreFilters({ active, children, label: text = 'More filters' }) {
    return _jsxs("details", { className: "ad-morefilters", open: active, "data-testid": "more-filters", children: [_jsxs("summary", { children: [text, active ? ' (in use)' : ''] }), _jsx("div", { children: children })] });
}
