// The pure half of the searchable list (SelectSearch.tsx): which choices fit what somebody typed, and in what order.
/** Lower case, no accents, one space between words: "Québec  City" is found by "quebec city". */
export const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}$%+.#]+/gu, ' ').trim();
/** Letters and digits only: "st johns" finds "St. John's". */
const bare = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '');
/** Every word typed must stand somewhere in the choice, in any order. The best fit is first; equal fits keep the page's own order.
 *  Nothing typed: every choice, untouched. */
export function match(all, typed) {
    const q = plain(typed), ask = q.split(' ').filter(Boolean);
    if (!ask.length)
        return all;
    const scored = [];
    for (const c of all) {
        const label = plain(c.label), hay = `${label} ${plain(c.group)} ${plain(c.words ?? '')}`, close = bare(hay);
        if (!ask.every((w) => hay.includes(w)) && !(bare(q).length > 2 && close.includes(bare(q))))
            continue;
        const n = label === q ? 0 : label.startsWith(q) ? 1 : ` ${label}`.includes(` ${q}`) ? 2 : ask.every((w) => ` ${label}`.includes(` ${w}`)) ? 3 : ask.every((w) => label.includes(w)) ? 4 : 5;
        scored.push({ c, n });
    }
    return scored.sort((a, b) => a.n - b.n || a.c.at - b.c.at).map((x) => x.c);
}
/** The same search over any rows, for a list an app draws itself: `say` gives the words of a row. */
export const fit = (rows, typed, say) => match(rows.map((r, at) => ({ at, label: say(r), group: '', off: false })), typed).map((c) => rows[c.at]);
/** The next choice that can be picked, from `from`, `by` steps away (1, -1, 10...). -1 when there is none. */
export function step(list, from, by) {
    const on = list.map((c, i) => (c.off ? -1 : i)).filter((i) => i >= 0);
    if (!on.length)
        return -1;
    const here = on.indexOf(from);
    if (here < 0)
        return by >= 0 ? on[0] : on.at(-1);
    return on[Math.max(0, Math.min(on.length - 1, here + by))];
}
/** Where the panel stands: under the field, or above it when there is more room there. Never past the edge of the screen. */
export function stand(at, view, want) {
    const gap = 4, edge = 8, under = view.h - at.bottom - gap - edge, over = at.top - gap - edge;
    const up = under < Math.min(want.h, 240) && over > under;
    const width = Math.min(Math.max(at.width, want.min ?? 240), view.w - edge * 2);
    return { left: Math.max(edge, Math.min(at.left, view.w - width - edge)), width, maxHeight: Math.max(120, Math.min(want.h, up ? over : under)), top: up ? null : at.bottom + gap, bottom: up ? view.h - at.top + gap : null };
}
