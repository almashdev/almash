// The bar at the top of an app's screens: which buttons it has. One map per brand app names every tab and page once; the
// kit lays the buttons out (rn/bar.tsx), the system's own bar on an iPhone and the drawn one on Android. A button a page or
// a person does not have (nobody signed in, no phone line) is left out and the next one takes its place. Pure: no React.

/** The names the kit knows (a symbol and a word come with them: bar-look.ts). A brand may use names of its own. */
export type BarKey =
  /** the brand's own line: shown only where the brand gives a `phone` */ 'call' | /** the person this page is about, over the same line */ 'callthem' | 'message'
  | /** the page's own main button */ 'primary' | /** the page's other buttons, always in the menu */ 'page' | 'create' | 'search' | 'filter' | 'alerts' | 'account' | 'share' | 'cart' | 'help'
  | /** the switch between a person's portals */ 'portals' | (string & {});
/** The two buttons that need a phone line. */
export const LINE_KEYS: readonly BarKey[] = ['call', 'callthem'];

export interface BarPlan {
  /** at the left of a tab, where an opened page has Back */ lead?: BarKey[];
  /** in sight, the most used first */ main: BarKey[];
  /** in the "..." menu; what does not fit in sight goes there too */ more?: BarKey[];
  /** more or fewer buttons in sight than usual */ room?: number;
}
/** By tab ('portal:tab') and by page path ('/staff/leads/[id]'; '[id]' is any one part, a last '*' the rest). 'tab' and 'page' are for what is not named. */
export type BarMap = Record<string, BarPlan>;
export type BarAt = { tab: string } | { path: string };

/** How many buttons stand in sight at the right, beside the menu. */
export const IN_SIGHT = { tab: 3, page: 2 } as const;
/** Large words on a phone: a tab keeps one button in sight, so that its name stands whole beside it ("Overview", not "Over..."). The others go into the menu. */
export const planAt = (plan: BarPlan, tab: boolean, w: { width: number; fontScale: number }): BarPlan =>
  (tab && w.width < 480 && w.fontScale >= 1.3 ? { ...plan, room: Math.min(plan.room ?? IN_SIGHT.tab, 1) } : plan);
const PLAIN: BarPlan = { lead: ['portals'], main: ['primary', 'callthem', 'call', 'alerts', 'account'], more: ['page', 'message', 'share', 'help'] };

/** How well a pattern names a path: -1 not at all; a written part counts more than an open one, and that more than a rest. */
function fit(pattern: string, path: string): number {
  const p = pattern.split('/'), a = path.split('/');
  let n = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '*' && i === p.length - 1) return a.length >= i ? n : -1;
    if (i >= a.length) return -1;
    if (p[i] === a[i]) n += 3; else if (/^\[.+\]$/.test(p[i]!) && a[i]) n += 2; else return -1;
  }
  return p.length === a.length ? n + 1 : -1;
}
export function planFor(map: BarMap, at: BarAt): BarPlan {
  if ('tab' in at) return map[at.tab] ?? map.tab ?? PLAIN;
  const path = at.path.split(/[?#]/)[0]!.replace(/(.)\/$/, '$1');
  let best: BarPlan | null = null, score = -1;
  for (const [k, plan] of Object.entries(map)) { const n = k.startsWith('/') ? fit(k, path) : -1; if (n > score) { score = n; best = plan; } }
  return best ?? map.page ?? PLAIN;
}
/** The tabs and pages a brand's map does not name: for the brand's own test, so a new screen gets its buttons on purpose. */
export const unnamed = (map: BarMap, screens: string[]): string[] => screens.filter((s) => (s.startsWith('/') ? !Object.keys(map).some((k) => k.startsWith('/') && fit(k, s) >= 0) : !(s in map)));

/** The keys of a plan in their places. Call is never pushed into the menu by the buttons before it. */
export function layBar(plan: BarPlan, has: (k: BarKey) => boolean, tab: boolean): { lead: BarKey[]; main: BarKey[]; more: BarKey[] } {
  const lead = tab ? (plan.lead ?? []).filter(has).slice(0, 1) : [];
  const seen = new Set(lead);
  const once = (ks: BarKey[]) => ks.filter((k) => has(k) && !seen.has(k) && !!seen.add(k));
  const want = once(plan.main);
  const room = plan.room ?? IN_SIGHT[tab ? 'tab' : 'page'];
  const must = want.filter((k) => LINE_KEYS.includes(k)).slice(0, room);
  let free = room - must.length;
  const main = want.filter((k) => must.includes(k) || (!LINE_KEYS.includes(k) && free-- > 0));
  return { lead, main, more: [...want.filter((k) => !main.includes(k)), ...once([...(tab ? plan.lead ?? [] : []), ...(plan.more ?? [])])] };
}

/** `own`: what the page itself told the bar; `every`: what the brand gives every screen. The page's button wins over the brand's of the same name. */
export function layItems<T extends { label: string }>(plan: BarPlan, own: { key: BarKey; item: T }[], every: Record<string, T | null | undefined>, tab: boolean, phone: boolean): { lead: T[]; main: T[]; more: T[][] } {
  const of = (k: BarKey): T | undefined => own.find((a) => a.key === k)?.item ?? every[k] ?? undefined;
  const laid = layBar(plan, (k) => k !== 'page' && !!of(k) && (phone || !LINE_KEYS.includes(k)), tab);
  const placed = new Set([...laid.lead, ...laid.main, ...laid.more]);
  // a page's own buttons are never lost, whatever its plan: the ones with no place of their own stand first in the menu
  const first = new Set<BarKey>();
  const rest = own.filter((a) => { const shown = placed.has(a.key) && !first.has(a.key); first.add(a.key); return !shown && (phone || !LINE_KEYS.includes(a.key)); }).map((a) => a.item);
  const taken = new Set<string>();
  const fresh = (l: T[]) => l.filter((i) => !taken.has(i.label) && !!taken.add(i.label));
  const at = (ks: BarKey[]) => ks.map((k) => of(k)!);
  return { lead: at(laid.lead), main: at(laid.main), more: [fresh(rest), fresh(at(laid.more))].filter((l) => l.length) };
}

/** A tab's large title: the page's own name when it is short, and then the page does not say it again; else the tab's. */
export function tabTitle(label: string, page?: string | null): { title: string; said: boolean } {
  const t = page?.trim() ?? '';
  return t && t.length <= 22 ? { title: t, said: true } : { title: label, said: false };
}

/** Whether a page keeps its place when the system's bar says it is lower now. A large title that goes into the bar, or a search that is
 *  used, makes the bar lower for a while, and the list under it must not jump. An opened page without a search has neither: there the
 *  first height can be one with room for a large title, and keeping it leaves an empty strip over the page. */
export const keepsPlace = (page: { /** its list runs on under the bar */ under: boolean; tab: boolean; search: boolean }): boolean => page.under && (page.tab || page.search);
