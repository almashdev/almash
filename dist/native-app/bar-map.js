// The bar at the top of an app's screens: which buttons it has. One map per brand app names every tab and page once; the
// kit lays the buttons out (rn/bar.tsx), the system's own bar on an iPhone and the drawn one on Android. A button a page or
// a person does not have (nobody signed in, no phone line) is left out and the next one takes its place. Pure: no React.
/** The two buttons that need a phone line. */
export const LINE_KEYS = ['call', 'callthem'];
/** How many buttons stand in sight at the right, beside the menu. */
export const IN_SIGHT = { tab: 3, page: 2 };
/** Large words on a phone: a tab keeps one button in sight, so that its name stands whole beside it ("Overview", not "Over..."). The others go into the menu. */
export const planAt = (plan, tab, w) => (tab && w.width < 480 && w.fontScale >= 1.3 ? { ...plan, room: Math.min(plan.room ?? IN_SIGHT.tab, 1) } : plan);
const PLAIN = { lead: ['portals'], main: ['primary', 'callthem', 'call', 'alerts', 'account'], more: ['page', 'message', 'share', 'help'] };
/** How well a pattern names a path: -1 not at all; a written part counts more than an open one, and that more than a rest. */
function fit(pattern, path) {
    const p = pattern.split('/'), a = path.split('/');
    let n = 0;
    for (let i = 0; i < p.length; i++) {
        if (p[i] === '*' && i === p.length - 1)
            return a.length >= i ? n : -1;
        if (i >= a.length)
            return -1;
        if (p[i] === a[i])
            n += 3;
        else if (/^\[.+\]$/.test(p[i]) && a[i])
            n += 2;
        else
            return -1;
    }
    return p.length === a.length ? n + 1 : -1;
}
export function planFor(map, at) {
    if ('tab' in at)
        return map[at.tab] ?? map.tab ?? PLAIN;
    const path = at.path.split(/[?#]/)[0].replace(/(.)\/$/, '$1');
    let best = null, score = -1;
    for (const [k, plan] of Object.entries(map)) {
        const n = k.startsWith('/') ? fit(k, path) : -1;
        if (n > score) {
            score = n;
            best = plan;
        }
    }
    return best ?? map.page ?? PLAIN;
}
/** The tabs and pages a brand's map does not name: for the brand's own test, so a new screen gets its buttons on purpose. */
export const unnamed = (map, screens) => screens.filter((s) => (s.startsWith('/') ? !Object.keys(map).some((k) => k.startsWith('/') && fit(k, s) >= 0) : !(s in map)));
/** The keys of a plan in their places. Call is never pushed into the menu by the buttons before it. */
export function layBar(plan, has, tab) {
    const lead = tab ? (plan.lead ?? []).filter(has).slice(0, 1) : [];
    const seen = new Set(lead);
    const once = (ks) => ks.filter((k) => has(k) && !seen.has(k) && !!seen.add(k));
    const want = once(plan.main);
    const room = plan.room ?? IN_SIGHT[tab ? 'tab' : 'page'];
    const must = want.filter((k) => LINE_KEYS.includes(k)).slice(0, room);
    let free = room - must.length;
    const main = want.filter((k) => must.includes(k) || (!LINE_KEYS.includes(k) && free-- > 0));
    return { lead, main, more: [...want.filter((k) => !main.includes(k)), ...once([...(tab ? plan.lead ?? [] : []), ...(plan.more ?? [])])] };
}
/** `own`: what the page itself told the bar; `every`: what the brand gives every screen. The page's button wins over the brand's of the same name. */
export function layItems(plan, own, every, tab, phone) {
    const of = (k) => own.find((a) => a.key === k)?.item ?? every[k] ?? undefined;
    const laid = layBar(plan, (k) => k !== 'page' && !!of(k) && (phone || !LINE_KEYS.includes(k)), tab);
    const placed = new Set([...laid.lead, ...laid.main, ...laid.more]);
    // a page's own buttons are never lost, whatever its plan: the ones with no place of their own stand first in the menu
    const first = new Set();
    const rest = own.filter((a) => { const shown = placed.has(a.key) && !first.has(a.key); first.add(a.key); return !shown && (phone || !LINE_KEYS.includes(a.key)); }).map((a) => a.item);
    const taken = new Set();
    const fresh = (l) => l.filter((i) => !taken.has(i.label) && !!taken.add(i.label));
    const at = (ks) => ks.map((k) => of(k));
    return { lead: at(laid.lead), main: at(laid.main), more: [fresh(rest), fresh(at(laid.more))].filter((l) => l.length) };
}
/** A tab's large title: the page's own name when it is short, and then the page does not say it again; else the tab's. */
export function tabTitle(label, page) {
    const t = page?.trim() ?? '';
    return t && t.length <= 22 ? { title: t, said: true } : { title: label, said: false };
}
/** Whether a page keeps its place when the system's bar says it is lower now. A large title that goes into the bar, or a search that is
 *  used, makes the bar lower for a while, and the list under it must not jump. An opened page without a search has neither: there the
 *  first height can be one with room for a large title, and keeping it leaves an empty strip over the page. */
export const keepsPlace = (page) => page.under && (page.tab || page.search);
