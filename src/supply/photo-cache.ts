// A picture from another business's website, served from our own address, so a page never shows whose server it is on
// (Ajar REQ-051). The caller gives only an address our database already holds, never one a visitor sent. The file is read
// with the guarded reader (public addresses only, size and time limits), made smaller by the caller's own picture library,
// and kept on disk under a size cap: the longest unused go first. A website is asked for one picture at a time: many sites
// turn away a reader that asks for ten at once, and a page would then miss pictures that are there. An answer that can change
// (busy, refused, too slow) is asked for again and forgotten soon; only a picture that is gone stays gone for ten minutes.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { guardedBytes } from './guarded-fetch.ts';

export interface PhotoCache {
  dir: string; userAgent: string; referer?: string;
  /** turns the bytes of any picture into a JPEG no wider than `width`; null or a throw when they are no picture */
  resize: (body: Uint8Array, width: number) => Promise<Uint8Array | null>;
  /** told what the website answered each time it was really asked: 'gone' is a 404 or 410, 'refused' is any other answer without a picture (busy, down, not a picture).
   *  A brand counts these and forgets an address that stays bad, so no card waits for a picture that never comes. Never awaited. */
  onAnswer?: (url: string, answer: 'ok' | 'gone' | 'refused') => void;
  maxTotalBytes?: number; maxSourceBytes?: number; timeoutMs?: number;
  /** tests only: the wait before each new try */ waitsMs?: readonly number[];
  /** tests only */ allowPrivate?: boolean;
}

/** The website answered, and what it holds is no picture we can show: asking again does not help. */
const GONE = Symbol('gone');
/** The same for us, but it may be a page that says "back soon": only a real 404 or 410 is called gone. */
const NO_PICTURE = Symbol('no picture');
type Read = Uint8Array | typeof GONE | typeof NO_PICTURE | null;

export function photoCache(o: PhotoCache): (url: string, width: number) => Promise<Uint8Array | null> {
  const cap = o.maxTotalBytes ?? 400_000_000, running = new Map<string, Promise<Uint8Array | null>>(), failed = new Map<string, number>(), lines = new Map<string, Promise<unknown>>(), refusals = new Map<string, number>(), waits = o.waitsMs ?? [1000, 3000];
  let written = Infinity, busy = 0; const queue: Array<() => void> = [];
  // a crawler or a few dead websites must not leave every other picture waiting: past this many, the answer is no picture
  const full = () => running.size >= 200;
  const slot = async () => { if (busy >= 4) await new Promise<void>((ok) => queue.push(ok)); else busy++; };
  const free = () => { const next = queue.shift(); if (next) next(); else busy--; };

  async function trim(): Promise<void> {
    const files = await Promise.all((await readdir(o.dir)).map(async (n) => { const s = await stat(join(o.dir, n)).catch(() => null); return s ? { n, size: s.size, at: s.mtimeMs } : null; }));
    let total = 0;
    for (const f of files.filter((x) => !!x).sort((a, b) => b.at - a.at)) { total += f.size; if (total > cap * 0.9) await rm(join(o.dir, f.n), { force: true }); }
  }

  async function read(url: string, width: number, file: string): Promise<Read> {
    await slot();
    try {
      const max = o.maxSourceBytes ?? 12_000_000;
      const page = await guardedBytes(url, { userAgent: o.userAgent, referer: o.referer, accept: 'image/*', timeoutMs: o.timeoutMs ?? 4000, maxBytes: max + 1, want: (t) => t.startsWith('image/'), allowPrivate: o.allowPrivate });
      if (page.status === 404 || page.status === 410) return GONE;
      if (page.status !== 200) return null;
      if (!page.body.length || page.body.length > max) return NO_PICTURE;
      const small = await o.resize(page.body, width).catch(() => null);
      if (!small) return NO_PICTURE;
      await mkdir(o.dir, { recursive: true });
      await writeFile(`${file}.part`, small); await rename(`${file}.part`, file);
      written += small.length;
      if (written > cap * 0.1) { written = 0; await trim(); }
      return small;
    } catch (e) { return /^refused|too many redirects/.test((e as Error).message) ? NO_PICTURE : null; } finally { free(); }
  }

  const tell = (url: string, r: Read) => { try { o.onAnswer?.(url, r === GONE ? 'gone' : r && r !== NO_PICTURE ? 'ok' : 'refused'); } catch { /* the picture does not wait for the count */ } };

  async function patient(url: string, width: number, file: string, host: string): Promise<Read> {
    // two pictures in a row were turned away at every try: the rest of the line does not wait through the same
    if ((failed.get(host) ?? 0) > Date.now()) return null;
    for (const wait of waits) {
      const r = await read(url, width, file);
      if (r) { refusals.delete(host); tell(url, r); return r; }
      await new Promise((ok) => setTimeout(ok, wait));
    }
    const last = await read(url, width, file);
    const n = last ? 0 : (refusals.get(host) ?? 0) + 1;
    if (n) refusals.set(host, n); else refusals.delete(host);
    if (n > 1) failed.set(host, Date.now() + 30_000);
    tell(url, last);
    return last;
  }

  /** One picture at a time from one website; the next starts when this one is done, waits included. */
  function inLine<T>(host: string, work: () => Promise<T>): Promise<T> {
    const p = (lines.get(host) ?? Promise.resolve()).then(work, work), end = p.catch(() => null);
    lines.set(host, end); void end.then(() => { if (lines.get(host) === end) lines.delete(host); });
    return p;
  }

  return async (url, width) => {
    const name = `${createHash('sha256').update(url).digest('hex')}-${width}.jpg`, file = join(o.dir, name);
    const kept = await readFile(file).catch(() => null);
    if (kept) { const now = new Date(); void utimes(file, now, now).catch(() => {}); return kept; }
    if ((failed.get(name) ?? 0) > Date.now()) return null;
    let p = running.get(name);
    if (!p && full()) return null;
    if (!p) {
      let host = ''; try { host = new URL(url).host; } catch { /* the reader refuses it */ }
      p = inLine(host, () => patient(url, width, file, host)).then((r) => {
        if (r && r !== GONE && r !== NO_PICTURE) return r;
        if (failed.size > 5000) failed.clear();
        failed.set(name, Date.now() + (r ? 600_000 : 30_000));
        return null;
      }).finally(() => running.delete(name));
      running.set(name, p);
    }
    return p;
  };
}
