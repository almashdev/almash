// A picture from another business's website, served from our own address, so a page never shows whose server it is on
// (Ajar REQ-051). The caller gives only an address our database already holds, never one a visitor sent. The file is read
// with the guarded reader (public addresses only, size and time limits), made smaller by the caller's own picture library,
// and kept on disk under a size cap: the longest unused go first.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { guardedBytes } from './guarded-fetch.ts';

export interface PhotoCache {
  dir: string; userAgent: string; referer?: string;
  /** turns the bytes of any picture into a JPEG no wider than `width`; null or a throw when they are no picture */
  resize: (body: Uint8Array, width: number) => Promise<Uint8Array | null>;
  maxTotalBytes?: number; maxSourceBytes?: number; timeoutMs?: number;
  /** tests only */ allowPrivate?: boolean;
}

export function photoCache(o: PhotoCache): (url: string, width: number) => Promise<Uint8Array | null> {
  const cap = o.maxTotalBytes ?? 400_000_000, running = new Map<string, Promise<Uint8Array | null>>(), failed = new Map<string, number>();
  let written = Infinity, busy = 0; const queue: Array<() => void> = [];
  // a crawler or a few dead websites must not leave every other picture waiting: past this many, the answer is no picture
  const full = () => queue.length >= 60;
  const slot = async () => { if (busy >= 4) await new Promise<void>((ok) => queue.push(ok)); else busy++; };
  const free = () => { const next = queue.shift(); if (next) next(); else busy--; };

  async function trim(): Promise<void> {
    const files = await Promise.all((await readdir(o.dir)).map(async (n) => { const s = await stat(join(o.dir, n)).catch(() => null); return s ? { n, size: s.size, at: s.mtimeMs } : null; }));
    let total = 0;
    for (const f of files.filter((x) => !!x).sort((a, b) => b.at - a.at)) { total += f.size; if (total > cap * 0.9) await rm(join(o.dir, f.n), { force: true }); }
  }

  async function make(url: string, width: number, file: string): Promise<Uint8Array | null> {
    await slot();
    try {
      const max = o.maxSourceBytes ?? 12_000_000;
      const page = await guardedBytes(url, { userAgent: o.userAgent, referer: o.referer, accept: 'image/*', timeoutMs: o.timeoutMs ?? 4000, maxBytes: max + 1, want: (t) => t.startsWith('image/'), allowPrivate: o.allowPrivate });
      if (page.status !== 200 || !page.body.length || page.body.length > max) return null;
      const small = await o.resize(page.body, width);
      if (!small) return null;
      await mkdir(o.dir, { recursive: true });
      await writeFile(`${file}.part`, small); await rename(`${file}.part`, file);
      written += small.length;
      if (written > cap * 0.1) { written = 0; await trim(); }
      return small;
    } catch { return null; } finally { free(); }
  }

  return async (url, width) => {
    const name = `${createHash('sha256').update(url).digest('hex')}-${width}.jpg`, file = join(o.dir, name);
    const kept = await readFile(file).catch(() => null);
    if (kept) { const now = new Date(); void utimes(file, now, now).catch(() => {}); return kept; }
    if ((failed.get(name) ?? 0) > Date.now()) return null;
    let p = running.get(name);
    if (!p && full()) return null;
    if (!p) {
      p = make(url, width, file).then((r) => { if (!r) { if (failed.size > 5000) failed.clear(); failed.set(name, Date.now() + 600_000); } return r; }).finally(() => running.delete(name));
      running.set(name, p);
    }
    return p;
  };
}
