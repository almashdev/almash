// REQ-120: what a brand's app shows outside the app: the Home Screen and Lock Screen widget (Board) and the Lock Screen and
// Dynamic Island card of the thing in progress right now (Live). The brand's server gives one function per role that returns
// a GlanceView; the server words everything and the phone only draws it, so what a widget says changes with a website release.
// A Lock Screen is public. So a text can only be one of the brand's own fixed phrases (Vocab) with a reference number, a
// count, a time or an item from the brand's own list in it: an amount, a name, a phone number, an email or an address has no
// way in, and `safeGlance` takes out whatever is not such a phrase. No imports: the server, the app and the tests share it.

export type GlanceTone = 'brand' | 'good' | 'warn' | 'bad' | 'quiet';
export type GlanceIcon = 'clock' | 'car' | 'home' | 'job' | 'alert' | 'done' | 'person' | 'box' | 'calendar' | 'chat' | 'key' | 'route' | 'print' | 'chain' | 'boat' | 'bed';

/** One line of the widget: what it is, a small note, when, and the page a tap opens. */
export interface BoardRow { title: string; note: string; /** "9:30 a.m.", "Late", "Fri" */ time: string; icon: GlanceIcon; tone: GlanceTone; path: string; /** see `picOk` */ pic?: string }
export interface Board {
  title: string; path: string;
  /** the one thing to read first; the clock of `until` counts down beside the label */
  lead: { value: string; label: string; icon: GlanceIcon; tone: GlanceTone; until: string | null; path: string; /** see `picOk` */ pic?: string };
  /** at most three */ rows: BoardRow[];
  /** said when there is no row */ nothing: string;
  /** the one thing that needs somebody, raised in the corner: "2 late" */ chip?: { text: string; tone: 'bad' | 'warn' };
}
/** One thing in progress. `kind` and `id` say what it is about, never what it says: a card swiped away stays away while its words change. */
export interface Live {
  kind: string; id: string; icon: GlanceIcon;
  title: string; step: string;
  /** a word or two for the Dynamic Island where no clock runs: "On the way", "Due now" */ short: string;
  /** a clock that counts up from here (a job timer) */ startsAt: string | null;
  /** a clock that counts down to here (an arrival); it wins over startsAt */ endsAt: string | null;
  /** after this the phone dims the card and shows `short` in place of the clock */ staleAt: string | null;
  path: string;
}
/** Another board the person can pick for their widget (iPhone: hold the widget, Edit Widget, Show). `name` is what that list says. */
export interface BoardChoice { name: string; board: Board }
export interface GlanceView { at: string; board: Board | null; /** up to six; only what this person's role may see */ more?: BoardChoice[]; /** most pressing first; a phone shows one at a time */ live: Live[] }

/** The brand's own words. Slots: {ref} a reference number, {n} a count, {time} a clock time or a day, {item} one of `items`. */
export interface Vocab { phrases: Readonly<Record<string, string>>; items?: readonly string[] }

const REF = '[A-Z]{1,5}(?:-[A-Z]{1,5}){0,2}-?\\d{1,8}(?:-\\d{1,3})?';
const COUNT = '\\d{1,4}';
const CLOCK = '(?:1[0-2]|[1-9])(?::[0-5]\\d)? ?[ap]\\.?m\\.?';
const DAY = '(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|[Tt]oday|[Tt]omorrow)\\.?(?:,? (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\\.? \\d{1,2})?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\\.? \\d{1,2}';
const TIME = `(?:${CLOCK}|(?:${DAY})(?:,? ${CLOCK})?)`;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** the spaces a phone's own formatter writes (narrow, no-break) count as a space */
const plain = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, ' ');

// never on a Lock Screen, whoever wrote the phrase
const NEVER: ReadonlyArray<[string, RegExp]> = [
  ['an amount', /[$\u20ac\u00a3\u00a5\u20bf%]|\b(?:CAD|USD|EUR|GBP|USDT|USDC|BTC|ETH|dollars?|cents?)\b|\d[.,]\d{2}(?!\d)/i],
  ['an email address', /@/],
  ['a phone number', /\+\d|\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}/],
  ['a postal code', /\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/i],
  ['an address', /\b\d{1,6}[a-z]? +(?:[\p{L}.'-]+ +){1,4}(?:st|street|ave|avenue|rd|road|dr|drive|blvd|boulevard|cres|crescent|ct|court|ln|lane|way|pl|place|pkwy|parkway|hwy|highway|terr|terrace|cir|circle|sq|square|trail|trl)\b/iu],
  ['a web address', /https?:|www\./i],
];

/** Why a text may not be on a Lock Screen, or null when it may. */
export function textProblem(text: string, v: Vocab, max = 60): string | null {
  const s = plain(text);
  if (!s) return null;
  for (const [what, re] of NEVER) if (re.test(s)) return what;
  if (s.length > max) return `over ${max} letters`;
  return known(v).some((re) => re.test(s)) ? null : "not one of the brand's own phrases";
}
const cache = new WeakMap<Vocab, RegExp[]>();
function known(v: Vocab): RegExp[] {
  const had = cache.get(v);
  if (had) return had;
  const items = (v.items ?? []).length ? `(?:${v.items!.map((x) => esc(plain(x))).join('|')})` : '(?!)';
  const slot: Record<string, string> = { ref: REF, n: COUNT, time: TIME, item: items };
  const of = (p: string) => new RegExp(`^${plain(p).split(/(\{\w+\})/).map((x) => (/^\{\w+\}$/.test(x) ? slot[x.slice(1, -1)] ?? '(?!)' : esc(x))).join('')}$`);
  const out = [...Object.values(v.phrases), '{ref}', '{n}', '{time}', '{item}'].map(of);
  cache.set(v, out);
  return out;
}

/** A phrase with its slots filled. An item that is not on the brand's list becomes `other` (the brand's word for it). */
export function sayer(v: Vocab, other = '') {
  return (key: string, slots: { ref?: string; n?: number; time?: string; item?: string } = {}): string => {
    const p = v.phrases[key];
    if (p === undefined) throw new Error(`glance: no phrase "${key}"`);
    return p.replace(/\{(\w+)\}/g, (_, k: string, at: number) => {
      const x = (slots as Record<string, unknown>)[k];
      // "Answer by tomorrow", but "Tomorrow" on its own
      if (k === 'time' && /[\p{L}\d}],? $/u.test(p.slice(0, at))) return String(x ?? '').replace(/^To(?=day|morrow)/, 'to');
      if (k === 'item') return v.items?.includes(String(x)) ? String(x) : other;
      return x === undefined || x === null ? '' : String(x);
    }).replace(/\s+/g, ' ').trim();
  };
}

/** An address of the site: a plain path, no query, no other site. */
export const pathOk = (p: string): boolean => /^\/(?!\/)[A-Za-z0-9/_.-]{0,200}$/.test(p) && !p.includes('..');
/** A picture for the widget: an address on the brand's own site that anybody may open (an item's public photo, never a person's,
 *  a customer's or a job's), already small: about 256 px wide, under 30 KB. The site's own resizer may be in it. */
export const picOk = (p: string): boolean => /^\/(?!\/)[A-Za-z0-9/_.-]{1,200}(?:\?[A-Za-z0-9%=&_.~-]{1,300})?$/.test(p) && !p.includes('..');
/** The pictures the boards name, each once, the first things' first: they stay when not all of them fit. */
export const picsOf = (...boards: ReadonlyArray<Board | null>): string[] => {
  const all = boards.filter((b): b is Board => !!b);
  return [...new Set([...all.map((b) => b.lead.pic), ...all.flatMap((b) => b.rows.map((r) => r.pic))].filter((p): p is string => !!p))];
};
/** On an iPhone the board and its pictures are kept in the keychain (GlanceStorage.swift), once for each time the widget draws again,
 *  and a widget has about 30 MB to draw in: so many letters each, and all of them. */
export const PIC_MAX = 40_000, PICS_MAX = 100_000;
/** The pictures that fit, in order. One too large is left out: the widget then draws its icon. */
export function fitPics(all: ReadonlyArray<readonly [path: string, src: string]>): Record<string, string> {
  let sum = 0;
  const out: Record<string, string> = {};
  for (const [path, src] of all) if (src.length <= PIC_MAX && sum + src.length <= PICS_MAX) { sum += src.length; out[path] = src; }
  return out;
}
/** The address in the app: `cleanguys://account/jobs/1`. */
export const appLink = (scheme: string, path: string): string => `${scheme}://${path.replace(/^\/+/, '')}`;

const time = (iso: string | null) => iso === null || Number.isFinite(Date.parse(iso));
function rowProblem(r: BoardRow, v: Vocab): string | null {
  const t = textProblem(r.title, v, 40) ?? textProblem(r.note, v, 40) ?? textProblem(r.time, v, 24);
  return t ?? (pathOk(r.path) ? null : 'a page the app cannot open');
}
function liveProblem(l: Live, v: Vocab): string | null {
  if (!/^[a-z][a-z_]{1,23}$/.test(l.kind) || !/^[A-Za-z0-9-]{1,64}$/.test(l.id)) return 'no identity';
  if (!time(l.startsAt) || !time(l.endsAt) || !time(l.staleAt)) return 'a time that is no time';
  if (!l.title || !l.short) return 'no words';
  return textProblem(l.title, v, 40) ?? textProblem(l.step, v, 60) ?? textProblem(l.short, v, 14) ?? (pathOk(l.path) ? null : 'a page the app cannot open');
}

/** The view with everything that may not leave the app taken out, and what was taken out and why (for the log: it repeats no text). */
export function safeGlance(view: GlanceView, v: Vocab): { view: GlanceView; refused: string[] } {
  const refused: string[] = [];
  const ok = (what: string, why: string | null) => { if (why) refused.push(`${what}: ${why}`); return !why; };
  // a picture that may not be used goes, its row stays and shows its icon
  const pic = <T extends { pic?: string }>(what: string, x: T): T => (x.pic === undefined || ok(what, picOk(x.pic) ? null : 'a picture that is not on the site') ? x : { ...x, pic: undefined });
  const safe = (b: Board): Board | null => {
    const rows = b.rows.filter((r, i) => ok(`row ${i + 1}`, rowProblem(r, v))).slice(0, 3).map((r, i) => pic(`picture ${i + 1}`, r));
    const head = textProblem(b.title, v, 24) ?? textProblem(b.lead.value, v, 24) ?? textProblem(b.lead.label, v, 40) ?? textProblem(b.nothing, v, 60)
      ?? (time(b.lead.until) ? null : 'a time that is no time') ?? (pathOk(b.path) && pathOk(b.lead.path) ? null : 'a page the app cannot open');
    if (!ok('board', head)) return null;
    const chip = b.chip && b.chip.text && ok('chip', textProblem(b.chip.text, v, 12)) ? b.chip : undefined;
    return { ...b, lead: pic('first picture', b.lead), rows, chip };
  };
  const board = view.board ? safe(view.board) : null;
  // the names stand in Apple's own list, so two may not be the same and none may be the word for "no choice"
  const more: BoardChoice[] = [];
  for (const m of view.more ?? []) {
    if (!ok('choice', m.name ? textProblem(m.name, v, 24) : 'no name') || m.name === AUTOMATIC || more.length === 6 || more.some((x) => x.name === m.name)) continue;
    const b = safe(m.board);
    if (b) more.push({ name: m.name, board: b });
  }
  return { view: { at: view.at, board, more, live: view.live.filter((l) => ok(`card ${l.kind}`.slice(0, 30), liveProblem(l, v))) }, refused };
}

/** What a card is about. */
export const liveKey = (l: Pick<Live, 'kind' | 'id'>): string => `${l.kind}:${l.id}`;

/** iOS keeps a card active for 8 hours at most, so a card is only for the day itself: never for a clock longer than that. */
export const LIVE_HOURS = 8;
const WINDOW = LIVE_HOURS * 3600_000;
export function liveNow(l: Live, now: number): boolean {
  const from = l.startsAt ? Date.parse(l.startsAt) : null, to = l.endsAt ? Date.parse(l.endsAt) : null;
  if (to !== null) return to - now <= WINDOW && now - to <= WINDOW;
  return from === null || (from - now <= 0 && now - from <= WINDOW);
}

/** The card a phone shows: the first in progress that it is showing now or was never given. `seen`: every card this phone was given. */
export function pickLive(live: readonly Live[], now: number, seen: readonly string[], showing: string | null = null): Live | null {
  return live.find((l) => liveNow(l, now) && (liveKey(l) === showing || !seen.includes(liveKey(l)))) ?? null;
}

/** "1.10.0 ios" or "1.10.0" is at least `min`. No version, or one that cannot be read: false, and nothing is started (a phone whose app cannot draw a card leaves an empty black box). */
export function atLeast(app: string | null | undefined, min: string): boolean {
  const n = /^(\d+)\.(\d+)(?:\.(\d+))?(?:$|[ (+-])/.exec((app ?? '').trim());
  const m = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(min);
  if (!n || !m) return false;
  for (let i = 1; i <= 3; i++) { const d = Number(n[i] ?? 0) - Number(m[i] ?? 0); if (d) return d > 0; }
  return true;
}

/** The brand on a widget and a card. The colours come in as data because a widget's drawing code can use nothing outside itself. */
export interface GlanceLook {
  name: string; scheme: string;
  /** the widget by the phone's light or dark mode; the card and the Lock Screen always use dark */
  light: GlanceColours; dark: GlanceColours;
  /** an SF Symbol for the brand, shown before the app has handed over anything */ symbol: string;
}
export interface GlanceColours { bg: string; card: string; text: string; dim: string; brand: string; good: string; warn: string; bad: string }
/** The look from the app's own theme (BrandTheme of native-app/theme), so the colours are written once. */
export function lookOf(t: { name: string; light: ThemeColours; dark: ThemeColours }, scheme: string, symbol: string): GlanceLook {
  const c = (x: ThemeColours): GlanceColours => ({ bg: x.card, card: x.surface, text: x.text, dim: x.text2, brand: x.ink, good: x.ok, warn: x.warn, bad: x.bad });
  return { name: t.name, scheme, symbol, light: c(t.light), dark: c(t.dark) };
}
interface ThemeColours { ink: string; card: string; surface: string; text: string; text2: string; ok: string; warn: string; bad: string }

/** What the card's drawing code reads. Every value a string: iOS keeps it as a property list, which cannot hold a null. */
export type LiveProps = { kind: string; icon: string; title: string; step: string; short: string; startsAt: string; endsAt: string; url: string; brand: string; bg: string; text: string; dim: string };
export function liveProps(l: Live, look: GlanceLook): LiveProps {
  const c = look.dark;
  return { kind: l.kind, icon: l.icon, title: l.title, step: l.step, short: l.short, startsAt: l.startsAt ?? '', endsAt: l.endsAt ?? '', url: appLink(look.scheme, l.path), brand: c.brand, bg: c.bg, text: c.text, dim: c.dim };
}
/** When the phone may no longer vouch for the card (ms): its own stale time, else the end of its countdown, never past the 8 hours. */
export function staleTime(l: Live, now: number, startedAt = now): number {
  const at = l.staleAt ?? l.endsAt;
  const end = startedAt + WINDOW;
  return at && Date.parse(at) > now ? Math.min(Date.parse(at), end) : end;
}

/** Edit Widget's first choice: the board the server puts first. Apple's sheet shows the stored value itself, so it is a plain word. */
export const AUTOMATIC = 'Automatic';
/** What the widget's drawing code reads. state: 'new' until the app has handed over anything (never "Sign in": the person may be signed in), 'out', 'in'. */
export type BoardProps = { board: string; /** JSON: BoardChoice[] */ more: string; look: string; /** JSON: a picture's address to the picture itself (iPhone) or its file (Android) */ pics: string; at: string; state: 'new' | 'out' | 'in' };
export const boardProps = (board: Board | null, state: BoardProps['state'], look: GlanceLook, at = '', pics: Record<string, string> = {}, more: readonly BoardChoice[] = []): BoardProps =>
  ({ board: board ? JSON.stringify(board) : '', more: JSON.stringify(more), look: JSON.stringify(look), pics: JSON.stringify(pics), at, state });
/** When the widget draws again by itself: now, when its countdown ends, and once the figures are a day old. */
export function boardTimeline(p: BoardProps, now: number): Array<{ date: Date; props: BoardProps }> {
  const boards = [...(p.board ? [JSON.parse(p.board) as Board] : []), ...(JSON.parse(p.more) as BoardChoice[]).map((m) => m.board)];
  const until = boards.map((b) => Date.parse(b.lead.until ?? ''));
  return [...new Set([now, ...until, p.at ? Date.parse(p.at) + 20 * 3600_000 : NaN])].filter((t) => t >= now).sort((a, b) => a - b).map((t) => ({ date: new Date(t), props: p }));
}

/** Clock words for a {time} slot, in the business's own time zone: "9:30 a.m.", "Today", "Fri, Jan 2". */
export function timeWords(tz: string) {
  const day = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: tz });
  return {
    clock: (iso: string) => plain(new Date(iso).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', timeZone: tz })),
    day: (iso: string, now: number) => {
      const t = Date.parse(iso);
      if (day(t) === day(now)) return 'Today';
      if (day(t) === day(now + 86_400_000)) return 'Tomorrow';
      return plain(new Date(t).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: tz })).replace(/\./g, '');
    },
  };
}
