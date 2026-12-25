'use client';
import { Outbox, Refused, type Finisher, type Options, type Result, type Sender, type Source, type Words, WORDS } from './core.ts';
import { readAnswer } from './answer.ts';
import { tabStore, type Row, type Rows } from './store.ts';

// The queue in a browser: files wait in IndexedDB (a reload or a closed tab loses nothing), go out three at a time, and each
// open tab holds a lock under its own name.

function table(name: string): Rows {
  let db: Promise<IDBDatabase> | null = null;
  const open = () => (db ??= new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('rows', { keyPath: 'id' });
    r.onsuccess = () => { r.result.onclose = () => { db = null; }; res(r.result); };
    r.onerror = () => { db = null; rej(r.error); };
  }));
  async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore, out: (v: T) => void) => void): Promise<T> {
    const d = await open();
    return new Promise<T>((res, rej) => {
      const t = d.transaction('rows', mode); let v: T;
      t.oncomplete = () => res(v); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
      fn(t.objectStore('rows'), (x) => { v = x; });
    });
  }
  return {
    all: () => tx<Row[]>('readonly', (s, out) => { const q = s.getAll(); q.onsuccess = () => out(q.result as Row[]); }),
    change: (fn) => tx('readwrite', (s, out) => {
      const q = s.getAll();
      q.onsuccess = () => { const c = fn(q.result as Row[]); for (const id of c.del ?? []) s.delete(id); for (const r of c.put ?? []) s.put(r); out(c.out); };
    }),
    put: (r) => tx<void>('readwrite', (s) => { s.put(r); }),
    del: (ids) => tx<void>('readwrite', (s) => { for (const id of ids) s.delete(id); }),
    wipe: () => tx<void>('readwrite', (s) => { s.clear(); })
  };
}

/** One key for a visitor who is not signed in (a public form with photos). Random, for a day. */
export function guestKey(name: string, now = Date.now()): string {
  const k = `${name}-uploads-guest`;
  try {
    const [id, born] = (localStorage.getItem(k) ?? '').split(' ');
    if (id && now - Number(born) < 24 * 3600 * 1000) return id;
    const fresh = `guest-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(k, `${fresh} ${now}`);
    return fresh;
  } catch { return 'guest-memory'; }
}

/**
 * The brand's one queue. Call it at the top of one 'use client' module and import that everywhere. `name` keeps queues
 * apart: a brand whose staff and customers sign in side by side makes one for each. Load senders and finishers on demand
 * (`async (a, r, c) => (await import('./finishers')).checkin(a, r, c)`), so a page that never uploads pays for none.
 */
export function createUploads(o: Options & { name: string }): Outbox {
  if (typeof window === 'undefined') return new Outbox(o, { store: { claim: async () => [], put: async () => {}, del: async () => {}, wipe: async () => {} }, online: () => false });
  const w = window as unknown as { __akUploads?: Record<string, Outbox> };
  const all = (w.__akUploads ??= {});
  if (all[o.name]) return all[o.name]!;

  const tab = Math.random().toString(36).slice(2, 12);
  const lock = `${o.name}-uploads-tab-`;
  const who = `${o.name}-uploads-user`;
  const locks = navigator.locks as LockManager | undefined;
  let locked = !!locks;
  const ready = locks ? new Promise<void>((res) => {
    locks.request(lock + tab, () => { res(); return new Promise<void>(() => {}); }).catch(() => { locked = false; res(); });
  }) : Promise.resolve();
  const box = new Outbox(o, {
    store: tabStore(table(`${o.name}-uploads`), tab, {
      ready,
      open: async () => (locked && locks ? new Set(((await locks.query()).held ?? []).map((l) => l.name ?? '').filter((n) => n.startsWith(lock)).map((n) => n.slice(lock.length))) : null)
    }),
    online: () => navigator.onLine !== false,
    current: (owner) => { try { return localStorage.getItem(who) === owner; } catch { return true; } },
    setCurrent: (owner) => { try { if (owner === null) localStorage.removeItem(who); else localStorage.setItem(who, owner); } catch { /* one tab, no memory */ } },
    prepare: async (file, words) => (await import('./shrink.ts')).smaller(file as File, words)
  });
  window.addEventListener('online', () => box.wake());
  // someone signed out or in, in another tab
  window.addEventListener('storage', (e) => { if (e.key === who || e.key === null) box.run(); });
  window.addEventListener('pageshow', () => box.run());
  window.addEventListener('beforeunload', (e) => { if (box.volatile()) { e.preventDefault(); e.returnValue = ''; } });
  setInterval(() => box.run(), 1_000);
  // the page before a reload, or a tab closed later, lets go of its files a moment after this one opens
  setTimeout(() => void box.load(), 1_500);
  setInterval(() => void box.load(), 10_000);
  return (all[o.name] = box);
}

const STALL = 60_000;
/**
 * A sender for a form route: POSTs the file as `field` with the job's args beside it and the key in `Idempotency-Key`.
 * `raw` sends the bytes alone as the body, for a route that reads its args from the address (then `url` is a function).
 * An upload that stops moving for a minute is given up and tried again.
 */
export function formSender(url: string | ((args: Record<string, string>) => string), o: { field?: string; raw?: boolean; headers?: Record<string, string>; read?: (r: Result) => Result; words?: Partial<Words> } = {}): Sender {
  const words = { ...WORDS, ...o.words };
  return (job, { key, signal, progress }) => new Promise<Result>((res, rej) => {
    const file = job.file as unknown as Blob;
    const to = new URL(typeof url === 'string' ? url : url(job.args), window.location.href);
    const fd = new FormData();
    for (const [k, v] of Object.entries(job.args)) fd.append(k, v);
    // the person's own file name stays on the device: it can name them
    fd.append(o.field ?? 'file', file, `file.${({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'video/quicktime': 'mov' } as Record<string, string>)[file.type] ?? 'bin'}`);
    const x = new XMLHttpRequest();
    let timer: ReturnType<typeof setTimeout>;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => x.abort(), STALL); };
    const end = (fn: () => void) => { clearTimeout(timer); signal.removeEventListener('abort', stop); fn(); };
    const stop = () => x.abort();
    x.open('POST', to);
    x.setRequestHeader('Idempotency-Key', key); x.setRequestHeader('Accept', 'application/json');
    if (o.raw) x.setRequestHeader('Content-Type', 'application/octet-stream');
    for (const [k, v] of Object.entries(o.headers ?? {})) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => { alive(); if (e.lengthComputable && e.total) progress(e.loaded / e.total); };
    x.onload = () => end(() => {
      try {
        // sent on to a sign-in page
        if (x.responseURL && new URL(x.responseURL).pathname !== to.pathname) throw new Refused(words.signIn);
        const r = readAnswer(x.status, x.responseText, words); res(o.read ? o.read(r) : r);
      } catch (e) { rej(e); }
    });
    x.onerror = x.onabort = () => end(() => rej(new Error('lost')));
    if (signal.aborted) { rej(new Error('stopped')); return; }
    signal.addEventListener('abort', stop);
    alive(); x.send(o.raw ? file : fd);
  });
}
export type { Finisher, Sender, Source };
