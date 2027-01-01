// What was opened before opens with no signal (REQ-112). It sits round the app's fetch, so no screen changes: a page on the
// brand's `keep` list is kept when the site answers, and shown again when the site cannot be reached. The site's newest answer
// always wins, a refusal is never hidden behind a copy, and each copy belongs to one person. Pure: the files, the cipher and
// the clock are handed in (rn/saved-files.ts), so the tests run it in Node.

export const SAVED_DAYS = 7;
const DAY = 86_400_000;
const MAX_CHARS = 600_000;
const MAX_FILES = 150;
/** Values that never stay on a phone, whatever page they are on. A brand adds its own with `strip`. */
const SECRET = /^(access|door|gate|entry|lock|lockbox|alarm)_?(code|pin)$|^(pin|passcode|password|secret|token|otp|cvv|cvc|iban|swift)$|(card|account|transit|routing|institution|licence|license|passport|sin)_?(number|no)$|^(id|licence|license|passport)_?(photo|front|back|scan|image|url)$/i;

/** Where copies live. `set` and `get` seal and open the text (rn/saved-files.ts); names say nothing about the person or the page. */
export interface SavedDisk { get(name: string): Promise<string | null>; set(name: string, text: string): Promise<void>; del(name: string): Promise<void>; list(): Promise<Array<{ name: string; at: number }>>; wipe(): Promise<void> }
type Init = { method?: string; headers?: Record<string, string> };
interface Reply { status: number; ok?: boolean; headers?: unknown; json: () => Promise<unknown> }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFetch = (url: any, init: any) => Promise<any>;
/** `good`: the site itself answered. */
type Got = { r: Reply; body: unknown; good: boolean };
interface Copy { url: string; who: string; v: string; at: number; body: Record<string, unknown> }

export interface SavedOptions {
  /** The API base, for example https://brand.example/api/m/v1. */
  base: string;
  /** The pages that may stay on the phone, matched on the path after the base. Never money, messages, ID photos, bank details,
   *  access codes, other people's details, or a page opened by a link with a key in it. */
  keep: RegExp[];
  disk: SavedDisk;
  /** The app's version: a copy made by another version is not shown. */
  version: string;
  hash: (s: string) => Promise<string>;
  /** More value names to leave out of a copy. */
  strip?: RegExp;
  now?: () => number;
  /** How long a slow signal may take before the copy is shown, how often a missing site is asked again, the pause before a second read. */
  slowMs?: number; againMs?: number; pauseMs?: number;
}

const isBody = (b: unknown): b is Record<string, unknown> => !!b && typeof b === 'object' && 'ok' in b;
/** A brand's list may name the home page "/v/", as the app called it before kit 0.121.3, or "/v". */
const kept = (keep: RegExp[], path: string) => keep.some((k) => k.test(path) || k.test(path.replace(/^(\/[^/?]+)(?=\?|$)/, '$1/')));
const down = (r: Reply) => r.status >= 502 && r.status <= 504;
/** The person behind a request: the subject of a token that names one, so a renewed token keeps its copies; else the token itself. */
export function personOf(auth: string | undefined): string {
  if (!auth) return 'public';
  const t = auth.replace(/^Bearer\s+/i, '');
  try {
    const { sub } = JSON.parse(atob(t.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown };
    if (typeof sub === 'string' && sub) return `sub:${sub}`;
  } catch { /* not a token that names a person */ }
  return t;
}
/** The same values where a page names them in words: a row [label, value], a figure with its label, a picture with its text. */
const NAMED = /\b(?:access|door|gate|entry|lock ?box|alarm) (?:code|pin)\b|\b(?:passcode|password|iban|swift|cvv|cvc)\b|\b(?:card|account|transit|routing|institution|licen[cs]e|passport) (?:number|no\.?)(?!\w)|\b(?:photo|picture|scan|front|back) of (?:your |the |their )?(?:id|licen[cs]e|passport)\b|\b(?:id|licen[cs]e|passport) (?:photo|picture|scan|front|back)\b/i;
const IN_WORDS = /\b((?:access|door|gate|entry|lock ?box|alarm) (?:code|pin)|passcode|password)\b(?:\s+is\b|\s*[:=])\s*[^\s,;]+/gi;
const NAMES = ['label', 'title', 'alt', 'name', 'k'], VALUES = ['value', 'text', 'src', 'url', 'detail', 'trailing', 'number', 'unit', 'says', 'v', 'copy'];
function without(v: unknown, more?: RegExp): unknown {
  if (typeof v === 'string') return v.replace(IN_WORDS, '$1 is not kept on the phone');
  if (Array.isArray(v)) return v.length === 2 && typeof v[0] === 'string' && NAMED.test(v[0]) ? [v[0], 'Shown with a signal'] : v.map((x) => without(x, more));
  if (!v || typeof v !== 'object') return v;
  const o = v as Record<string, unknown>, named = NAMES.some((k) => typeof o[k] === 'string' && NAMED.test(o[k]));
  return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, SECRET.test(k) || more?.test(k) ? null : named && VALUES.includes(k) && (typeof x === 'string' || typeof x === 'number') ? '' : without(x, more)]));
}

export function createSaved(o: SavedOptions) {
  const { now = Date.now, slowMs = 6_000, againMs = 20_000, pauseMs = 1_500 } = o;
  let from: number | null = null;
  /** a page could not be read and had no copy: it is asked for again too */
  let away = false;
  let all = 0;
  // each sign-out is a new turn for that person: an answer asked for before it is never kept
  const turns = new Map<string, number>();
  const watchers = new Set<() => void>();
  const backs = new Set<() => void>();
  // an answer that came after its copy was shown: the next read of the page takes it instead of asking once more
  const late = new Map<string, { at: number; r: Reply }>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  // after a save the page before it would be wrong: for a minute only a missing signal shows a copy, not a slow one
  let wrote = -Infinity;
  const calm = () => { from = null; away = false; if (timer) { clearTimeout(timer); timer = null; } for (const w of watchers) w(); };

  const set = (v: number | null) => {
    const lost = from !== null || away, same = v === from;
    if (v === null) away = false;
    from = v;
    if (v === null && timer) { clearTimeout(timer); timer = null; }
    if (!same) for (const w of watchers) w();
    if (lost && v === null) for (const b of backs) b();
  };
  const turnOf = (who: string) => `${all}.${turns.get(who) ?? 0}`;
  const nameOf = async (who: string, path: string) => `${who.slice(0, 20)}-${(await o.hash(path)).slice(0, 24)}`;

  async function put(who: string, path: string, body: Record<string, unknown>, turn: string): Promise<void> {
    try {
      const text = JSON.stringify({ url: path, who, v: o.version, at: now(), body: without(body, o.strip) as Record<string, unknown> } satisfies Copy);
      const name = await nameOf(who, path);
      if (turn !== turnOf(who)) return;
      if (text.length > MAX_CHARS) { await o.disk.del(name); return; }
      await o.disk.set(name, text);
      // signed out while it was being written: it goes again
      if (turn !== turnOf(who)) await o.disk.del(name);
    } catch { /* a full phone only means no copy */ }
  }
  async function take(who: string, path: string): Promise<Copy | null> {
    try {
      const turn = turnOf(who);
      const raw = await o.disk.get(await nameOf(who, path));
      if (!raw || turn !== turnOf(who)) return null;
      const c = JSON.parse(raw) as Copy;
      return c.url === path && c.who === who && c.v === o.version && now() - c.at < SAVED_DAYS * DAY ? c : null;
    } catch { return null; }
  }
  /** Forget one person's copies (their `authorization` value), or everybody's. Call it on every sign-out. */
  async function forget(auth?: string | null): Promise<void> {
    late.clear();
    if (auth === undefined || auth === null) { all++; calm(); await o.disk.wipe().catch(() => undefined); return; }
    const who = await o.hash(personOf(/^Bearer /i.test(auth) ? auth : `Bearer ${auth}`));
    turns.set(who, (turns.get(who) ?? 0) + 1);
    calm();
    try { for (const f of await o.disk.list()) if (f.name.startsWith(`${who.slice(0, 20)}-`)) await o.disk.del(f.name); } catch { /* nothing kept */ }
  }

  function wrap<F extends AnyFetch>(f: F): F {
    const live = async (url: string, init: Init): Promise<Got> => {
      const got = (await f(url, init)) as Reply;
      const body = await got.json().catch(() => null);
      return { body, good: isBody(body) && !down(got), r: { status: got.status, ok: got.ok, headers: got.headers, json: async () => body } };
    };
    /** A page that is never kept, with no signal: only asked whether the site answers again. */
    const later = (url: string, init: Init) => {
      timer = setTimeout(() => { timer = null; if (away || from !== null) void live(url, init).then((x) => (x.good ? set(null) : later(url, init)), () => later(url, init)); }, againMs);
      (timer as { unref?: () => void }).unref?.();
    };
    const asked = async (url: string, init: Init = {}): Promise<Reply> => {
      const path = url.startsWith(o.base) ? url.slice(o.base.length) : url;
      const reading = (init.method ?? 'GET') === 'GET';
      if (!reading || !kept(o.keep, path)) {
        if (!reading) { wrote = now(); late.clear(); }
        const x = await live(url, init).catch((e: unknown) => { if (reading) { away = true; if (!timer) later(url, init); } throw e; });
        if (!reading) { wrote = now(); late.clear(); }
        if (x.good) set(null);
        return x.r;
      }
      const auth = init.headers?.authorization;
      const who = await o.hash(personOf(auth));
      const turn = turnOf(who), key = `${who} ${path}`;
      const soon = late.get(key);
      late.delete(key);
      if (soon && now() - soon.at < 30_000) return soon.r;

      const settle = async (x: Got): Promise<Reply> => {
        if (isBody(x.body)) {
          if (x.body.ok === true) await put(who, path, x.body, turn);
          // the site ended this sign-in: what it showed goes. A token that names its person may only need a new one.
          else if (x.body.code === 'auth' && auth) { if (!personOf(auth).startsWith('sub:')) await forget(auth); }
          // refused or gone: what the page showed before is not shown again
          else if (x.r.status < 500 && x.body.code !== 'rate') await o.disk.del(await nameOf(who, path)).catch(() => undefined);
        }
        return x.r;
      };
      const again = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          if ((from === null && !away) || turn !== turnOf(who)) return;
          void live(url, init).catch(() => null).then(async (x) => {
            if ((from === null && !away) || turn !== turnOf(who)) return;
            if (!x?.good) { again(); return; }
            await settle(x);
            if (isBody(x.body) && x.body.ok === true) late.set(key, { at: now(), r: x.r });
            set(null);
          });
        }, againMs);
        (timer as { unref?: () => void }).unref?.();
      };
      const show = (c: Copy): Reply => {
        const body = { ...c.body, savedAt: c.at };
        set(c.at); again();
        return { status: 200, ok: true, json: async () => body };
      };

      const began = now();
      let why: unknown = null;
      const first = live(url, init).catch((e: unknown) => { why = e ?? new Error('offline'); return null; });
      let t: ReturnType<typeof setTimeout> | undefined;
      const slow = new Promise<'slow'>((ok) => { t = setTimeout(() => ok('slow'), slowMs); });
      let x = await Promise.race([first, slow]);
      clearTimeout(t);
      if (x === 'slow') {
        const c = now() - wrote < 60_000 ? null : await take(who, path);
        if (c && turn === turnOf(who)) {
          void first.then(async (y) => {
            if (!y?.good || turn !== turnOf(who)) return;
            await settle(y);
            // the answer the copy stood in for: the screen reads again and gets it at once
            if (wrote < began) late.set(key, { at: now(), r: y.r });
            set(null);
          });
          return show(c);
        }
        x = await first;
      }
      if (x?.good) { const r = await settle(x); set(null); return r; }
      // a page behind a refusal without our words (401 to 404) is not shown from a copy
      if (x && x.r.status >= 400 && x.r.status < 500) return x.r;
      const c = await take(who, path);
      if (c && x && down(x.r)) {
        // the site is starting again: one more read before the copy
        await new Promise((ok) => setTimeout(ok, pauseMs));
        const y = await live(url, init).catch(() => null);
        if (y?.good) { const r = await settle(y); set(null); return r; }
      }
      if (c && turn === turnOf(who)) return show(c);
      if (x) return x.r;
      away = true; again();
      throw why;
    };
    return asked as unknown as F;
  }

  return {
    wrap, forget,
    /** When the page on show was loaded, while a copy is on show; else null. */
    get: () => from,
    subscribe: (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; },
    /** The site answers again: a screen that shows a copy reads once more. */
    onBack: (b: () => void) => { backs.add(b); return () => { backs.delete(b); }; },
    /** Copies over seven days old, and the oldest when there are many. Once, when the app starts. */
    sweep: async (): Promise<void> => {
      try {
        const files = (await o.disk.list()).sort((a, b) => b.at - a.at);
        for (const [i, f] of files.entries()) if (i >= MAX_FILES || now() - f.at >= SAVED_DAYS * DAY) await o.disk.del(f.name);
      } catch { /* tried again at the next start */ }
    }
  };
}
export type Saved = ReturnType<typeof createSaved>;

/** "Weak or no signal. This page is from 3:10 p.m." With the day when it is not today. `all`: one line over every screen. */
export function savedLine(at: number, now = Date.now(), zone?: string, all = false): string {
  const d = new Date(at), o = { timeZone: zone };
  const day = (x: Date) => x.toLocaleDateString('en-CA', o);
  const time = d.toLocaleTimeString('en-US', { ...o, hour: 'numeric', minute: '2-digit' }).replace(/\s?([AP])M$/, (_m, x: string) => `\u00a0${x.toLowerCase()}.m.`); // as the site writes it; the space does not break, so "a.m." never stands alone on a line
  const when = day(d) === day(new Date(now)) ? time : `${d.toLocaleDateString('en-US', { ...o, weekday: 'long', month: 'short', day: 'numeric' })}, ${time}`;
  return all ? `Weak or no signal. You see what was loaded ${when.includes(',') ? 'on' : 'at'} ${when}` : `Weak or no signal. This page is from ${when}`;
}
