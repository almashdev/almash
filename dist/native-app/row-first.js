// An alert that names a row ("/staff/approvals?on=<id>", src/list) opens the same page in the app. The app asks the server for the
// page's view document, so the server puts that row first and marks it: every app already on a phone gets it, with no new build.
// A card or a list line is the row when the id stands in it (its own id, a link, a button's values).
const ABOUT = { text: 'From your alert', tone: 'accent' };
const isThing = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
/** The same document with the row first among its neighbours, or the document as it was when no row holds the id.
 *  `marked`: the row says "From your alert", in the words of view.ts; an app with its own document format leaves it out. */
export function rowFirst(doc, id, marked = true) {
    if (!/^[\w:.@-]{1,120}$/.test(id))
        return doc;
    const named = new RegExp(`(?<![\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
    const holds = (x) => named.test(JSON.stringify(x) ?? '');
    const row = (x) => x.t === 'card' || x.t === 'panel' || (x.t === undefined && typeof x.id === 'string' && typeof x.title === 'string');
    const mark = (x) => (!marked ? x : x.t ? { ...x, blocks: [{ t: 'badges', items: [ABOUT] }, ...(x.blocks ?? [])] } : { ...x, badge: x.badge ?? ABOUT });
    const walk = (x) => {
        if (Array.isArray(x)) {
            const at = x.findIndex(holds), hit = x[at];
            if (at < 0)
                return [x, false];
            const [inner, done] = walk(hit);
            if (!isThing(hit) || !row(hit))
                return [x.map((v, i) => (i === at ? inner : v)), done];
            // only among its own neighbours: a card never leaves the heading it stands under
            let from = at;
            while (from > 0 && isThing(x[from - 1]) && x[from - 1].t === hit.t && row(x[from - 1]))
                from -= 1;
            const rest = x.filter((_, i) => i !== at);
            return [[...rest.slice(0, from), done ? inner : mark(inner), ...rest.slice(from)], true];
        }
        if (isThing(x))
            for (const k of ['blocks', 'items', 'rows', 'doc', 'data', 'view'])
                if (x[k] && typeof x[k] === 'object' && holds(x[k])) {
                    const [v, done] = walk(x[k]);
                    if (done)
                        return [{ ...x, [k]: v }, true];
                }
        return [x, false];
    };
    return walk(doc)[0];
}
/** The same for plain rows (an app screen that draws its own list): in each list that holds the row once, it comes first. */
export function rowsFirst(data, id, deep = 4) {
    if (deep < 0 || !data || typeof data !== 'object')
        return data;
    if (Array.isArray(data)) {
        const hits = data.flatMap((x, i) => (isThing(x) && Object.values(x).some((v) => (typeof v === 'string' || typeof v === 'number') && String(v) === id) ? [i] : []));
        return (hits.length === 1 && hits[0] > 0 ? [data[hits[0]], ...data.filter((_, i) => i !== hits[0])] : data);
    }
    let out = data;
    for (const [k, v] of Object.entries(out)) {
        const n = rowsFirst(v, id, deep - 1);
        if (n !== v)
            out = { ...out, [k]: n };
    }
    return out;
}
let asked = [];
/** The app opened this page: a path ("/staff/refunds?on=7"), or the value of `on` itself. The lists it reads next begin with that row. */
export function askRow(at) {
    const s = typeof at === 'string' ? at : '', id = s.startsWith('/') ? new URLSearchParams(s.split('#')[0].split('?')[1] ?? '').get('on') : s;
    if (id && id.length <= 120 && asked[0] !== id)
        asked = [id, ...asked.filter((x) => x !== id)].slice(0, 5);
}
/** What a read brought, with the rows the person was sent to first (api-core.ts calls it on every read). */
export const askedFirst = (data) => asked.reduceRight((d, id) => rowsFirst(d, id), data);
/** For the app's one API route: the answer to GET .../<page>?on=<id> with that row first; every other answer passes as it is. */
export async function withRowFirst(req, res, marked = true) {
    const q = new URL(req.url).searchParams, id = q.get('on') ?? new URLSearchParams(q.get('path')?.split('#')[0].split('?')[1] ?? '').get('on'); // some apps send the page in ?path=
    if (!id || req.method !== 'GET' || res.status !== 200 || !(res.headers.get('content-type') ?? '').includes('json'))
        return res;
    const headers = new Headers(res.headers);
    for (const h of ['content-length', 'etag', 'content-encoding'])
        headers.delete(h);
    return new Response(JSON.stringify(rowFirst(await res.json(), id, marked)), { status: 200, headers });
}
