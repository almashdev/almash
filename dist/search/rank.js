// On-site search ranking (from CarmaCars features/search/index-items.ts, brand-neutral). Pure: the server builds the list,
// the browser ranks it, the tests share it. Each brand supplies its own items (pages, portals, products, places, guides).
/** Lower case, accents and punctuation off, for matching. */
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** The items that match every word typed, best first: a title that starts with the query, then a title word that does,
 *  then a title containing it, then the other words. When fewer than three match every word ("toronto boat"), those that
 *  match some of them follow, the most words first. Sign-in words lift the 'portals' group. At most `max`. */
export function rankItems(items, query, max = 20) {
    const q = norm(query);
    if (!q)
        return [];
    const words = q.split(' ');
    const scored = [];
    items.forEach((it, i) => {
        const t = norm(it.t);
        const all = `${t} ${norm(it.s ?? '')} ${norm(it.w ?? '')}`;
        const missing = words.filter((w) => !all.includes(w)).length;
        if (missing === words.length)
            return;
        let score = -1000 * missing;
        if (t.startsWith(q))
            score += 100;
        else if ((' ' + t).includes(' ' + q))
            score += 60;
        else if (t.includes(q))
            score += 40;
        for (const w of words) {
            if ((' ' + t).includes(' ' + w))
                score += 10;
            else if (t.includes(w))
                score += 5;
        }
        if (it.g === 'portals' && /sign|login|log in|portal/.test(q))
            score += 15;
        scored.push([score, i, it]);
    });
    const whole = scored.filter((x) => x[0] >= 0);
    return (whole.length < 3 ? scored : whole).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, max).map((x) => x[2]);
}
/** Checks a brand's list: local paths only, each once, every group named. Returns the problems (empty = fine). */
export function checkItems(items, groups) {
    const bad = [];
    const seen = new Set();
    for (const it of items) {
        if (!it.h.startsWith('/') || it.h.startsWith('//'))
            bad.push(`not a local path: ${it.h}`);
        if (!(it.g in groups))
            bad.push(`unknown group "${it.g}": ${it.t}`);
        const k = `${it.h} ${it.t}`;
        if (seen.has(k))
            bad.push(`twice: ${k}`);
        seen.add(k);
    }
    return bad;
}
export const addRecent = (list, r) => [r, ...list.filter((x) => x.href !== r.href)].slice(0, 5);
export function readRecent(raw) {
    try {
        const v = JSON.parse(raw ?? '[]');
        return Array.isArray(v) ? v.filter((x) => typeof x?.label === 'string' && typeof x.href === 'string' && /^\/(?![\/\\])/.test(x.href)).slice(0, 5) : [];
    }
    catch {
        return [];
    }
}
