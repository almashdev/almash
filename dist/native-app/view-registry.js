/** Match "/staff/leads/123" against "/staff/leads/:id" (a trailing "*" takes the rest as params.rest). */
export function matchRoute(route, path) {
    const a = route.split('/').filter(Boolean), b = path.split('/').filter(Boolean);
    const star = a[a.length - 1] === '*';
    if (star ? b.length < a.length - 1 : a.length !== b.length)
        return null;
    const p = {};
    for (let i = 0; i < a.length; i++) {
        const seg = a[i] ?? '', got = b[i] ?? '';
        if (seg === '*') {
            p.rest = b.slice(i).join('/');
            break;
        }
        if (seg.startsWith(':'))
            p[seg.slice(1)] = decodeURIComponent(got);
        else if (seg !== got)
            return null;
    }
    return p;
}
export function createRegistry() {
    const defs = [];
    const dyn = (r) => r.split('/').filter((s) => s.startsWith(':') || s === '*').length;
    return {
        view: (d) => { defs.push(d); },
        all: () => defs,
        /** Literal routes win over :param routes. */
        find(path) {
            const hits = defs.map((d) => ({ def: d, params: matchRoute(d.route, path) })).filter((h) => !!h.params);
            hits.sort((x, y) => dyn(x.def.route) - dyn(y.def.route));
            return hits[0] ?? null;
        }
    };
}
