// REQ-125: one list with filters. The filters live in the web address, so a search can be shared, reloaded and followed by a
// search engine; the brand's server reads the address, filters, counts and pages. Pure: shared by the web list and the app sheet.
export interface Choice { value: string; label: string; /** how many are left with this choice and the other filters */ n?: number }
interface Named { key: string; label: string }
interface Told { /** how many have not told us this fact: said beside the filter, and offered once it is used */ untold?: number }
export type Filter =
  | (Named & Told & { kind: 'one'; options: Choice[]; any: string; /** shown as the row of chips above the list */ lead?: boolean; /** keys that make no sense after this one changes */ resets?: string[] })
  | (Named & Told & { kind: 'many'; options: Choice[] })
  | (Named & { kind: 'text' })
  | (Named & { kind: 'flag' ; n?: number })
  | (Told & { kind: 'range'; key: string; keys: [string, string]; label: string; labels: [string, string]; hint?: string })
  | { kind: 'dates'; key: string; keys: [string, string]; label: string; labels: [string, string]; min?: string; hint?: string };
/** What the address asks for. A filter with several choices keeps them joined by commas. */
export type BrowseState = Record<string, string>;
/** The key that lists the filters whose "has not told us" places are kept in the list. */
export const OPEN = 'open';
/** The order of a list, in the same words on every brand (REQ-129). The first is what a list shows by itself: sql/feed-order.sql.tmpl. */
export const SORT_WORDS = { near: 'Nearest first', low: 'Price: low to high', high: 'Price: high to low', new: 'Newest first' } as const;

export const keysOf = (f: Filter): string[] => ('keys' in f ? [...f.keys] : [f.key]);
export const chosen = (s: BrowseState, key: string): string[] => (s[key] ? s[key]!.split(',') : []);

/** Reads the keys a brand knows out of an address. Repeated keys (a plain form sends them so) become one list. */
export function readState(keys: readonly string[], params: Record<string, string | string[] | undefined> | URLSearchParams): BrowseState {
  const out: BrowseState = {};
  for (const k of [...keys, OPEN, 'sort', 'page']) {
    const raw = params instanceof URLSearchParams ? params.getAll(k) : [params[k] ?? []].flat();
    const v = [...new Set(raw.flatMap((x) => (raw.length > 1 ? x.split(',') : [x])).map((x) => x.trim()).filter(Boolean))].join(',').slice(0, 300);
    if (v && !(k === 'page' && !/^[1-9]\d{0,3}$/.test(v)) && !(k === 'page' && v === '1')) out[k] = v;
  }
  return out;
}
/** A changed search: empty values go, and it starts at the first page again unless the page itself changed. */
export function change(s: BrowseState, patch: Record<string, string | null | undefined>): BrowseState {
  const next: BrowseState = { ...s, ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? ''])) };
  if (!('page' in patch)) delete next.page;
  for (const k of Object.keys(next)) if (!next[k] || (k === 'page' && next[k] === '1')) delete next[k];
  return next;
}
/** A new choice for a `one` filter: what hangs on the old choice goes with it. */
export const choose = (f: Extract<Filter, { kind: 'one' }>, s: BrowseState, value: string): BrowseState => change(s, { ...Object.fromEntries((f.resets ?? []).map((k) => [k, ''])), [f.key]: value });
export const toggle = (s: BrowseState, key: string, value: string): BrowseState => {
  const all = chosen(s, key);
  return change(s, { [key]: (all.includes(value) ? all.filter((x) => x !== value) : [...all, value]).join(',') });
};
export function hrefOf(path: string, s: BrowseState): string {
  const q = new URLSearchParams(Object.entries(s).filter(([, v]) => v)).toString().replace(/%2C/g, ',');
  return q ? `${path}?${q}` : path;
}
/** The same search without one filter (and without its "not told" places). */
export const without = (f: Filter, s: BrowseState): BrowseState => change(s, { ...Object.fromEntries([...keysOf(f), ...('resets' in f ? f.resets ?? [] : [])].map((k) => [k, ''])), [OPEN]: chosen(s, OPEN).filter((x) => x !== f.key).join(',') });
export const isOn = (f: Filter, s: BrowseState): boolean => keysOf(f).some((k) => !!s[k]);
/** The filters in use as words, each with the search that is left when it goes. */
export function inUse(filters: Filter[], s: BrowseState): Array<{ id: string; label: string; next: BrowseState }> {
  return filters.flatMap((f) => {
    if (!isOn(f, s)) return [];
    if (f.kind === 'many') return chosen(s, f.key).map((v) => { const next = toggle(s, f.key, v); return { id: `${f.key}:${v}`, label: f.options.find((o) => o.value === v)?.label ?? v, next: next[f.key] ? next : without(f, s) }; });
    const next = without(f, s);
    if (f.kind === 'one') return [{ id: f.key, label: `${f.label}: ${f.options.find((o) => o.value === s[f.key])?.label ?? s[f.key]!}`, next }];
    if (f.kind === 'flag') return [{ id: f.key, label: f.label, next }];
    if (f.kind === 'text') return [{ id: f.key, label: `"${s[f.key]}"`, next }];
    const [a, b] = f.keys.map((k) => s[k]);
    return [{ id: f.key, label: `${f.label}: ${a && b ? `${a} to ${b}` : a ? `from ${a}` : `up to ${b}`}`, next }];
  });
}
/** The search with every filter gone; the order stays. */
export const cleared = (s: BrowseState): BrowseState => (s.sort ? { sort: s.sort } : {});
/** Page numbers to link: the first, the last and those around this one; 0 stands for a gap. */
export function pageList(page: number, pages: number): number[] {
  const want = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return want.flatMap((n, i) => (i && n - want[i - 1]! > 1 ? [0, n] : [n]));
}
/** Choices worth showing: with something behind them, or chosen now. */
export const live = (options: Choice[], on: string[]): Choice[] => options.filter((o) => o.n !== 0 || on.includes(o.value));
export const count = (n: number, [one, many]: [string, string]): string => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`;
/** The line under a filter about the ones that never said. */
export const untoldLine = (n: number, on: boolean): string => (on ? `Also show the ${n.toLocaleString('en-CA')} that ${n === 1 ? 'has' : 'have'} not told us` : `${n.toLocaleString('en-CA')} ${n === 1 ? 'has' : 'have'} not told us`);
