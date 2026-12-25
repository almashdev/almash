import { gunzipSync } from 'node:zlib';
import { isBot } from '../track/shared.ts';
import { LENS_ACTIONS, LENS_READS, MAX_LENS_BYTES, cleanLens, lensChannel, lensSampled, sanitizeCopy, type LensBatch } from './model.ts';

// Lens, the server's side: the recorder's route and the staff route, built once here so a brand only wires them.
// The recorder's route checks size (MAX_LENS_BYTES), shape (cleanLens), bots and pace (one write per 1.5 seconds per tab
// here unless it carries clicks or a page copy, 900 an hour per visitor in app.lens_ingest). The body is read as a stream and stopped at the cap. A page copy is
// kept only when the server asked for it or a rage or dead click came with it; the database caps copies per visitor, per
// hour and in all. The start of a page and the poll answer from a 3 second memory of the settings, so they cost no database
// read. A signed-in person (the brand's `signedIn`) keeps clicks and scrolling only: no page copy and no live view.
// Database: sql/lens.sql.tmpl.
export type LensRpc = <T>(fn: string, args: Record<string, unknown>) => Promise<T>;
interface LensState { on: boolean; sample: number; live: boolean; watching: Set<string> }
const H = { 'cache-control': 'no-store' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...H, 'content-type': 'application/json' } });
const none = () => new Response(null, { status: 204, headers: H });
export const STATE_MS = 3000;

/** The body as text, read as a stream and stopped at `max` bytes (a chunked body sends no length up front): null past it. */
export async function readCapped(req: Request, max: number): Promise<string | null> {
  if (!req.body) return '';
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > max) { await reader.cancel().catch(() => undefined); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

export interface LensIngestDeps {
  rpc: LensRpc;
  /** the daily anonymous visitor key the brand's beacon uses (security/rate.ts addressKey), or null */
  visitor: (req: Request) => Promise<string | null>;
  /** true when the request carries a signed-in person's session cookie */
  signedIn: (req: Request) => boolean;
  /** the brand's own private first segments */
  skip?: RegExp;
  /** headless browsers count as visitors (local end-to-end tests only) */
  allowHeadless?: boolean;
}

/** The POST handler of the brand's /api/lens. */
export function createLensIngest(d: LensIngestDeps): { POST: (req: Request) => Promise<Response>; stale: () => void } {
  let state: { at: number; v: LensState } | undefined;
  let loading: Promise<LensState> | undefined;
  const fresh = new Map<string, number>();
  const lastWrite = new Map<string, number>();
  const lastTouch = new Map<string, number>();
  /** page views this process asked for a copy of (the start's answer `want`), for an hour */
  const asked = new Map<string, number>();
  const read = async (): Promise<LensState> => {
    if (state && Date.now() - state.at < STATE_MS) return state.v;
    loading ??= (async () => {
      try {
        const r = await d.rpc<{ on: boolean; sample: number; live: boolean; watching: string[] | null }>('lens_state', {});
        state = { at: Date.now(), v: { on: r.on, sample: r.sample, live: r.live, watching: new Set(r.watching ?? []) } };
      } catch {
        // the database is slow: keep the last answer, or record nothing
        state = { at: Date.now() - STATE_MS + 1000, v: state?.v ?? { on: false, sample: 0, live: false, watching: new Set() } };
      } finally { loading = undefined; }
      return state!.v;
    })();
    return loading;
  };
  /** A page and device no copy was taken of lately (in this process, within the hour): ask this visitor for one. */
  const wantCopy = (path: string, dev: string) => {
    const k = `${path}|${dev}`, now = Date.now(), at = fresh.get(k);
    if (at && now - at < 3600_000) return false;
    if (fresh.size > 5000) fresh.clear();
    fresh.set(k, now);
    return true;
  };
  /** A copy is kept only when the server asked for it (a sampled session, a page it wanted, a watched tab) or a rage or dead
   *  click in this batch shows something went wrong: a copy the server did not ask for is dropped, so a forged recorder
   *  cannot fill the disk. The database caps copies per visitor and per hour again. */
  const keepCopy = (b: LensBatch, rec: boolean) => {
    if (rec || b.clicks.some((c) => c.k === 'r' || c.k === 'd')) return true;
    const at = asked.get(b.pv);
    return at !== undefined && Date.now() - at < 3600_000;
  };
  async function POST(req: Request): Promise<Response> {
    if ((req.headers.get('sec-fetch-site') ?? '').toLowerCase() === 'cross-site') return json({ ok: false }, 403);
    if (isBot(req.headers.get('user-agent'), d.allowHeadless)) return none();
    if (Number(req.headers.get('content-length') ?? 0) > MAX_LENS_BYTES) return json({ ok: false }, 413);
    const text = await readCapped(req, MAX_LENS_BYTES);
    if (text === null) return json({ ok: false }, 413);
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { return json({ ok: false }, 400); }
    const b = cleanLens(raw, d.skip);
    if (!b) return json({ ok: false }, 400);
    const s = await read();
    if (!s.on) return json({ on: false });
    const signed = d.signedIn(req);
    const rec = !signed && lensSampled(b.sid, s.sample);
    const watch = !signed && s.live && s.watching.has(b.sid);
    const visitor = await d.visitor(req);
    if (!visitor) return none();
    // a poll tells the database the tab is still open at most every 30 seconds (the Live list), else it answers from memory
    if (b.poll) {
      const now = Date.now();
      if (now - (lastTouch.get(b.sid) ?? 0) >= 30_000) {
        if (lastTouch.size > 5000) lastTouch.clear();
        lastTouch.set(b.sid, now);
        void d.rpc('lens_ingest', { p: { sid: b.sid, poll: true, path: b.path, visitor, signed_in: signed } }).catch(() => null);
      }
      return json({ on: true, rec, watch });
    }
    if (b.live && !watch) return json({ on: true, rec, watch: false });
    const now = Date.now();
    // one that carries clicks or the page's copy is always kept: the browser has already let go of them (REQ-103)
    if (!b.fin && !b.live && !b.start && !b.z && !b.clicks.length && now - (lastWrite.get(b.sid) ?? 0) < 1500) return none();
    if (lastWrite.size > 5000) lastWrite.clear();
    lastWrite.set(b.sid, now);
    const ch = b.start ? lensChannel(b.ref, b.utm) : null;
    const p = { ...b, z: signed || !keepCopy(b, rec || (b.live === true && watch)) ? undefined : b.z, visitor, signed_in: signed, ...(ch ? { channel: ch.channel, grp: ch.group } : {}) };
    const out = await d.rpc<{ on: boolean; watch?: boolean } | null>('lens_ingest', { p }).catch(() => null);
    if (b.fin) return none();
    const want = b.start ? !signed && wantCopy(b.path, b.dev) : undefined;
    if (want) { if (asked.size > 5000) asked.clear(); asked.set(b.pv, now); }
    return json({ on: true, rec, watch: out?.watch ?? watch, ...(b.start ? { want } : {}) });
  }
  return { POST, stale: () => { state = undefined; } };
}

/** The stored copy as text staff may draw: unpacked (bounded: a forged packet cannot grow past 3 MB) and cleaned again.
 *  `origin` is the site's own origin: only its addresses (and relative ones) stay in the copy. */
export function openCopy(z: string | null | undefined, origin?: string): string | null {
  if (!z) return null;
  try { return sanitizeCopy(gunzipSync(Buffer.from(z, 'base64'), { maxOutputLength: 3_000_000 }).toString('utf8'), origin); } catch { return null; }
}

export interface LensStaffDeps {
  rpc: LensRpc;
  /** the signed-in staff member allowed to use Lens (the brand's Admin and Sales) with the session's assurance level
   *  ('aal2' after the second step; the database refuses anything else), or null */
  staff: () => Promise<{ id: string; aal: string } | null>;
  /** the ingest route's stale(), so a new watch is seen at the visitor's next poll */
  stale?: () => void;
}
const msg = (e: unknown) => (e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '').slice(0, 200) : 'Something went wrong');

/** GET (reads) and POST (actions) of the brand's /api/staff/lens. The database checks the staff member again. */
export function createLensStaff(d: LensStaffDeps): { GET: (req: Request) => Promise<Response>; POST: (req: Request) => Promise<Response> } {
  return {
    async GET(req) {
      const s = await d.staff();
      if (!s) return json({ error: 'Sign in first' }, 401);
      const u = new URL(req.url);
      const what = u.searchParams.get('what') ?? '';
      if (!(LENS_READS as readonly string[]).includes(what)) return json({ error: 'Unknown read' }, 400);
      const p: Record<string, string> = {};
      for (const k of ['view', 'session', 'path', 'device', 'days', 'kind', 'since', 'limit']) { const v = u.searchParams.get(k); if (v) p[k] = v.slice(0, 300); }
      try {
        const r = await d.rpc<Record<string, unknown>>('lens_read', { p_by: s.id, p_aal: s.aal, p_name: what, p });
        if (what === 'lens_snapshot' || what === 'lens_frame') {
          const { z, ...rest } = r as { z?: string } & Record<string, unknown>;
          return json({ ...rest, html: openCopy(z, u.origin) });
        }
        return json(r);
      } catch (e) { return json({ error: msg(e) }, 403); }
    },
    async POST(req) {
      if ((req.headers.get('sec-fetch-site') ?? '').toLowerCase() === 'cross-site') return json({ error: 'Not permitted' }, 403);
      const s = await d.staff();
      if (!s) return json({ error: 'Sign in first' }, 401);
      const b = (await req.json().catch(() => null)) as ({ action?: string } & Record<string, unknown>) | null;
      if (!b?.action || !(LENS_ACTIONS as readonly string[]).includes(b.action)) return json({ error: 'Unknown action' }, 400);
      const { action, ...p } = b;
      try {
        const out = await d.rpc<unknown>('lens_do', { p_by: s.id, p_aal: s.aal, p_name: action, p });
        d.stale?.();
        return json(out);
      } catch (e) { return json({ error: msg(e) }, 400); }
    }
  };
}
