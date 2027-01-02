// The tools above a staff list (REQ-112; reference platform REQ-1336 and REQ-1356): find, filter and sort the rows the page
// already loaded. Works on the rows as the server drew them, so a business wires its one Table and every list has them.
// Pure and server safe: no hooks. The browser part is ListTools.tsx.
import { Children, Fragment, isValidElement } from 'react';
import { SORT_LABEL } from "../sort/sort.js";
export const LIST_SORTS = ['newest', 'oldest', 'az', 'usual'];
export const LIST_SORT_LABEL = { newest: SORT_LABEL.newest, oldest: SORT_LABEL.oldest, az: SORT_LABEL.az, usual: 'Usual order' };
export const LIST_ID = /^[a-z0-9-]{2,60}$/;
const FILTER_HEADS = /^(status|state|stage|type|kind|role|source|channel|method|area|city|place|business|service|category|plan|priority|network|chain|coin|currency|team|department|assigned|assigned to|who has it|payment|for|by|owner|shown|result|how bad|partner|slot|change|lister|who)$/i;
// a column that says when the row began or was last touched; never one that says when something is due
const TIME_HEADS = /^(when|date|day|time|created|added|asked|sent|received|started|opened|joined|since|published|updated|reported|requested|applied|paid|paid on|paid out|came in|issued|latest|imported|signed|waiting since|decided|last (seen|run|sign-in|active|change))$/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const CLOCK = String.raw `(?:,? (\d{1,2}):(\d{2}) ?(a\.?m\.?|p\.?m\.?|UTC)?)?`;
const MONTH = String.raw `(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?`;
const M_FIRST = new RegExp(String.raw `^(?:\w{3}, )?${MONTH} (\d{1,2})(?:, (\d{4}))?${CLOCK}$`, 'i');
const D_FIRST = new RegExp(String.raw `^(\d{1,2}) ${MONTH}(?: (\d{4}))?${CLOCK}$`, 'i');
/** A date as the Almash sites write it ("Nov 8, 3:05 p.m.", "Nov 8, 2026", "8 Nov, 15:05 UTC", "2026-11-08", "08/11/2026") as a number to
 *  sort by, or null. A date without a year is the last one that is not more than `ahead` days from now. */
export function timeIn(text, now = Date.now(), ahead = 14) {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text), num = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    if (iso)
        return Date.UTC(+iso[1], +iso[2] - 1, +iso[3]);
    if (num)
        return Date.UTC(+num[3], +num[2] - 1, +num[1]);
    const a = M_FIRST.exec(text), b = a ? null : D_FIRST.exec(text);
    const [mon, day, year, h, min, half] = a ? a.slice(1) : b ? [b[2], b[1], ...b.slice(3)] : [];
    if (!mon)
        return null;
    const hour = h === undefined ? 0 : /^[ap]/i.test(half ?? '') ? (+h % 12) + (/^p/i.test(half) ? 12 : 0) : +h;
    const at = (y) => Date.UTC(y, MONTHS.indexOf(mon.slice(0, 3).toLowerCase()), +day, hour, +(min ?? 0));
    if (year)
        return at(+year);
    const y = new Date(now).getUTCFullYear();
    return [y + 1, y, y - 1].map(at).find((t) => t <= now + ahead * 86_400_000) ?? at(y);
}
const WORD_PROPS = ['children', 'word', 'label', 'text', 'title', 'value', 'status', 'state', 's'];
// of a record handed to a part (<Contact p={person} />), only what such a part shows
const RECORD_KEYS = ['name', 'full_name', 'email', 'phone', 'title', 'label', 'number'];
const CAPS = [20, 30, 40, 50, 60, 100, 150, 200, 250, 300, 400, 500, 1000];
/** The words of a drawn part. A part of the business's own is read by its words (children, label, value, status). */
export function wordsIn(node, say) {
    const out = [];
    const walk = (n) => {
        if (typeof n === 'string' || typeof n === 'number' || typeof n === 'bigint') {
            out.push(String(n));
            return;
        }
        if (Array.isArray(n)) {
            n.forEach(walk);
            return;
        }
        if (!isValidElement(n))
            return;
        const p = n.props;
        if (typeof n.type === 'string' || n.type === Fragment) {
            if (n.type === 'script' || n.type === 'style' || n.type === 'svg' || n.type === 'form' || n.type === 'button')
                return;
            if (n.type === 'select') { // only what is chosen in it, not every choice
                const v = p.value ?? p.defaultValue, on = Children.toArray(p.children).find((c) => isValidElement(c) && c.props.value === v);
                if (on) {
                    out.push(' ');
                    walk(on.props.children);
                    out.push(' ');
                }
                return;
            }
            out.push(' ');
            walk(p.children);
            out.push(' ');
            return;
        }
        if (typeof p.action === 'function')
            return; // a form of the business's own
        for (const k of WORD_PROPS) {
            const v = p[k];
            if (v === undefined || v === null || typeof v === 'boolean' || typeof v === 'function')
                continue;
            out.push(' ');
            if (k !== 'children' && typeof v === 'string')
                out.push(say?.(v) ?? v.replaceAll('_', ' '));
            else
                walk(v);
            out.push(' ');
            return;
        }
        for (const v of Object.values(p))
            if (v && typeof v === 'object' && !Array.isArray(v) && !isValidElement(v))
                for (const k of RECORD_KEYS) {
                    const w = v[k];
                    if (typeof w === 'string')
                        out.push(' ', w, ' ');
                }
    };
    walk(node);
    return out.join('').replace(/\s+/g, ' ').trim();
}
/** A field somebody fills in that is not in a form of its own: such a row must stay on the page, or what was typed is lost. */
function hasField(node) {
    if (Array.isArray(node))
        return node.some(hasField);
    if (!isValidElement(node))
        return false;
    const p = node.props;
    // a form, or a part of the business's own that may be one
    if (node.type === 'form' || (typeof node.type !== 'string' && node.type !== Fragment))
        return false;
    if (node.type === 'select' || node.type === 'textarea' || (node.type === 'input' && p.type !== 'hidden'))
        return true;
    return hasField(p.children);
}
/** A part of the row that may hold what somebody typed or opened: a form, a field, a fold, or a part of the business's own without words. */
function holds(node) {
    if (Array.isArray(node))
        return node.some(holds);
    if (!isValidElement(node))
        return false;
    const p = node.props;
    if (typeof node.type === 'string' ? ['form', 'details', 'select', 'textarea'].includes(node.type) || (node.type === 'input' && p.type !== 'hidden') : node.type !== Fragment && wordsIn(node) === '')
        return true;
    return holds(p.children);
}
// a row that adds up the others: such a table is a report, and its rows keep their places
const SUM_ROW = /^(sub)?totals?\b|^(net|(opening|closing) balance)$/i;
// these headings can also say when something is planned
const PLANNED = /^(when|date|day|time)$/i;
const flat = (rows) => Children.toArray(rows).flatMap((r) => isValidElement(r) && r.type === Fragment ? flat(r.props.children) : [r]);
const cellsOf = (row) => (isValidElement(row) ? Children.toArray(row.props.children) : []);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const big = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/** Everything ListTools needs, from the rows (<tr> or <li>) and the headings of their cells ([] for a plain list). */
export function listData(rows, heads, o = {}) {
    const all = flat(rows);
    const cells = all.map((r) => cellsOf(r).map((c) => wordsIn(c, o.say)));
    // rows that are parts of the business's own, or that join cells, have no columns to read: found by their words only
    const columns = heads.length > 0 && cells.every((c) => c.length === heads.length);
    const wanted = o.filters?.map((h) => h.toLowerCase());
    const filters = [];
    if (columns)
        heads.forEach((h, at) => {
            if (filters.length >= 3 || !(wanted ? wanted.includes(h.toLowerCase()) : FILTER_HEADS.test(h.trim())))
                return;
            const options = [...new Set(cells.map((c) => big(c[at])))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
            if (options.length >= 2 && options.length <= 12 && options.length <= all.length / 2 && options.every((x) => x.length <= 40))
                filters.push({ name: h.trim(), options, at });
        });
    // the first column of times, when nearly every row has one
    const at = columns ? heads.findIndex((h, c) => {
        if (!TIME_HEADS.test(h.trim()))
            return false;
        const said = cells.filter((x) => x[c]);
        return said.length > all.length / 2 && said.filter((x) => timeIn(x[c]) !== null).length >= said.length * 0.8;
    }) : -1;
    const falls = (t) => new Set(t).size > 1 && t.every((x, i) => i === 0 || x <= t[i - 1]);
    const read = (ahead) => cells.map((c) => (at < 0 ? null : timeIn(c[at], undefined, ahead)));
    let when = read(1);
    if (at >= 0 && PLANNED.test(heads[at].trim()) && !falls(when.filter((t) => t !== null)))
        when = read(14);
    const items = all.map((node, i) => ({
        k: isValidElement(node) && node.key !== null ? String(node.key) : String(i), node,
        t: (columns ? cells[i].join(' ') : wordsIn(node, o.say)).toLowerCase().slice(0, 400),
        n: columns ? cells[i][0].toLowerCase().slice(0, 80) : '',
        d: when[i],
        f: filters.map((x) => big(cells[i][x.at])),
        ...(isValidElement(node) && typeof node.type === 'string' && holds(node.props.children) ? { stay: true } : {})
    }));
    // the page reads newest first: it says so, or the times in its rows only go down
    const times = items.flatMap((i) => (i.d === null ? [] : [i.d]));
    const def = o.order ?? (falls(times) ? 'newest' : 'usual');
    const sorts = def === 'newest' ? ['newest', 'oldest'] : new Set(times).size > 1 ? ['usual', 'newest', 'oldest'] : ['usual'];
    if (columns && at !== 0 && new Set(items.map((i) => i.n)).size > 1)
        sorts.push('az');
    if (o.sort === false)
        sorts.splice(0, sorts.length, def);
    const id = slug(o.id ?? (heads.join('-') || 'list')).slice(0, 60).replace(/-+$/, '');
    return {
        id: LIST_ID.test(id) ? id : 'list', items, filters: filters.map(({ name, options }) => ({ name, options })), sorts, def, find: o.find !== false,
        tools: o.tools !== false && all.length >= (o.min ?? 8) && !all.some(hasField) && !cells.some((c) => SUM_ROW.test(c[0] ?? '')),
        cap: o.cap ? (all.length >= o.cap ? o.cap : null) : CAPS.includes(all.length) ? all.length : null,
        ...(!o.cap && CAPS.includes(all.length) ? { capGuess: true } : {})
    };
}
/** An alert's address names one row of a list: /staff/approvals?on=<its id> (Almash REQ-156). The row's React key is that id. */
export const ROW_PARAM = 'on';
const ROW_ID = /^[A-Za-z0-9][\w.:-]{0,79}$/;
export const rowAsked = (search) => { const v = new URLSearchParams(search).get(ROW_PARAM) ?? ''; return ROW_ID.test(v) ? v : null; };
/** React writes a key as ".$id", or ".0:$id" in a list inside a list, and a colon in it as "=2". */
export const rowOf = (items, id) => (id ? items.find((i) => i.k === id || i.k.endsWith('$' + id.replace(/:/g, '=2'))) : undefined);
/** The rows that fit what was typed and picked, in the chosen order. Every typed word is somewhere in the row. */
export function pickItems(d, q, picked, sort) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const on = d.filters.map((f, at) => ({ at, v: picked[f.name] })).filter((x) => x.v && d.filters[x.at].options.includes(x.v));
    const out = d.items.filter((i) => words.every((w) => i.t.includes(w)) && on.every((x) => i.f[x.at] === x.v));
    if (sort === d.def || sort === 'usual')
        return out;
    if (d.def === 'newest' && sort === 'oldest')
        return out.reverse();
    if (sort !== 'az')
        return out.map((x, i) => [x, i]).sort(([a, i], [b, j]) => (a.d === null || b.d === null ? Number(a.d === null) - Number(b.d === null) : sort === 'oldest' ? a.d - b.d : b.d - a.d) || i - j).map(([x]) => x);
    return out.map((x, i) => [x, i]).sort(([a, i], [b, j]) => (a.n === '' || b.n === '' ? Number(a.n === '') - Number(b.n === '') : a.n.localeCompare(b.n, 'en', { numeric: true, sensitivity: 'base' })) || i - j).map(([x]) => x);
}
/** What the database returned, as saved sorts; anything else is left out. */
export function savedSorts(v) {
    const out = {};
    if (v && typeof v === 'object')
        for (const [k, s] of Object.entries(v))
            if (LIST_ID.test(k) && LIST_SORTS.includes(s))
                out[k] = s;
    return out;
}
/** POST /api/list-sort {list, sort}: keeps one person's sort of one list. `who` is the signed-in person's id, or null. */
export function listSortRoute(o) {
    const say = (status) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
    return async (req) => {
        const site = (req.headers.get('sec-fetch-site') ?? 'same-origin').toLowerCase();
        if (site !== 'same-origin')
            return say(403);
        if (!(req.headers.get('content-type') ?? '').startsWith('application/json'))
            return say(415);
        const raw = await req.text().catch(() => '');
        if (raw.length > 300)
            return say(413);
        let b;
        try {
            b = JSON.parse(raw);
        }
        catch {
            b = null;
        }
        if (!b || typeof b.list !== 'string' || !LIST_ID.test(b.list) || !LIST_SORTS.includes(b.sort))
            return say(400);
        const person = await o.who();
        if (!person)
            return say(401);
        await o.save(person, b.list, b.sort);
        return say(204);
    };
}
