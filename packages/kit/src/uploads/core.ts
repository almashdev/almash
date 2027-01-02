// Photos and files sent behind the person (ported from the reference platform, Dec 25): a queue of files ("jobs") and of the
// saves that wait for them ("finishes"). The person goes on to the next step at once. A save runs only when every file it
// waits for has arrived, or the person took the others away. No browser, React or phone code here: browser.ts and
// native-app/rn/uploads.ts wire it to a device.

export type Result = Record<string, unknown>;
/** A File in the browser; on the phone the file's place on disk (uri) with its type and size. */
export interface Source { size: number; type: string; name?: string; uri?: string }
export interface Limit { /** the most bytes sent (after a photo was made smaller) */ bytes?: number; /** like an input's accept */ accept?: string }

interface Common {
  /** also the idempotency key: the server stores or saves once for it (server.ts) */
  id: string; group: string;
  /** the opaque key of the person whose file it is */
  owner: string;
  /** false: never written to the device (an identity document) */
  keep: boolean;
  tries: number; after: number; born: number; error?: string;
}
export interface Job extends Common {
  /** null once it has arrived */
  file: Source | null; name: string; type: string;
  sender: string; args: Record<string, string>; limit: Limit; shrink: boolean;
  /** true: the server has all it needs when the file arrives; no save waits for it */
  alone: boolean;
  /** refused stays in view until Retry or Remove; a lost connection goes back to waiting and is tried again by itself */
  state: 'waiting' | 'sending' | 'done' | 'refused'; progress?: number; result?: Result;
}
export interface Finish extends Common {
  kind: string; args: unknown;
  /** "Check-in 1042", and the page to go back to */
  label: string; href: string;
  /** the files it waits for */
  ids: string[];
  state: 'waiting' | 'running' | 'refused';
}
export type Entry = ({ t: 'job' } & Job) | ({ t: 'finish' } & Finish);

export interface Store {
  /** Forget what is older than `oldest`; with a person given, forget everyone else's; answer that person's entries no open tab holds. */
  claim(owner: string | null, oldest: number): Promise<Entry[]>;
  /** Rejects when the device cannot keep it (full, or private browsing). */
  put(e: Entry): Promise<void>;
  del(ids: string[]): Promise<void>;
  wipe(): Promise<void>;
}

/** Thrown by a sender or a finisher when the server said no: trying again by itself would get the same answer. */
export class Refused extends Error {}

export interface SendContext { /** send this with the file: a retry carries the same one */ key: string; signal: AbortSignal; progress: (share: number) => void }
export type Sender = (job: Job & { file: Source }, ctx: SendContext) => Promise<Result>;
export type Finisher = (args: unknown, results: Result[], ctx: { key: string }) => Promise<void>;

export interface Words {
  choose: string; camera: string;
  empty: string; type: string; big: (mb: number) => string; unreadable: string; gone: string;
  refused: string; signIn: string; offline: string;
  /** one photo's state */
  waiting: string; sending: string; done: string; retrying: string;
  retry: string; remove: string; photo: (n: number) => string;
  over: (n: number, max: number) => string;
  /** the line under the picker, and the tray's */
  progress: (sent: number, total: number) => string; allSent: (n: number) => string; needs: (n: number) => string; tray: (n: number) => string; noConnection: string; stuck: string; hide: string;
  saves: (label: string) => string; notSaved: (label: string) => string; lost: (n: number) => string;
  open: string; again: string; without: string; discard: string; keep: string; discardSure: (label: string) => string;
}
const s = (n: number) => (n === 1 ? '' : 's');
export const WORDS: Words = {
  choose: 'Choose photos', camera: 'Take a photo',
  empty: 'That file is empty. Choose another one.', type: 'This kind of file cannot be used here.',
  big: (mb) => `The file is over ${mb} MB. Choose a smaller one.`,
  unreadable: 'That photo could not be read. Take a new one, or choose a JPEG.', gone: 'The photo is no longer on this device. Add it again.',
  refused: 'The file could not be saved. Try again, or remove it.', signIn: 'Sign in again, then add the photo.', offline: 'No connection. It will be sent by itself.',
  waiting: 'Waiting', sending: 'Sending', done: 'Sent', retrying: 'Trying again soon',
  retry: 'Retry', remove: 'Remove', photo: (n) => `photo ${n}`,
  over: (n, max) => `${n} not added: ${max} is the most here.`,
  progress: (sent, total) => `${sent} of ${total} sent. You can carry on.`, allSent: (n) => `${n} photo${s(n)} sent.`,
  needs: (n) => `${n} not sent. Retry or remove ${n === 1 ? 'it' : 'them'}.`,
  tray: (n) => `Sending ${n} photo${s(n)}`, noConnection: 'waiting for a connection',
  stuck: 'Not sent yet. It goes on by itself, you can carry on.', hide: 'Hide',
  saves: (l) => `${l} saves when its photos arrive`, notSaved: (l) => `${l} is not saved`,
  lost: (n) => `${n} photo${s(n)} did not stay on this device. Open it to add ${n === 1 ? 'it' : 'them'} again.`,
  open: 'Open', again: 'Try again', without: 'Save without', discard: 'Discard', keep: 'Keep', discardSure: (l) => `Discard ${l} and its photos?`
};

export const WEEK = 7 * 24 * 3600 * 1000;
export const backoff = (tries: number): number => Math.min(60_000, 2_000 * 2 ** Math.max(0, tries - 1));

/** A person's key or a group names no one: letters, digits, - _ : . only, no address, and not a phone number. */
export function opaque(v: string): boolean {
  return /^[A-Za-z0-9_.:-]{1,160}$/.test(v) && !/(^|[^A-Za-z0-9])\+?1?[-.]?\d{3}[-.]?\d{3}[-.]?\d{4}($|[^A-Za-z0-9-])/.test(v);
}

/** Does this file fit an input's accept list? A phone that gives no type (HEIC) is judged by the name. */
export function accepts(accept: string | undefined, f: { type?: string; name?: string }): boolean {
  const list = (accept ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return true;
  const name = (f.name ?? '').toLowerCase();
  const type = (f.type ?? '').toLowerCase() || (/\.(jpe?g|png|webp|gif|hei[cf])$/.test(name) ? 'image/*' : /\.pdf$/.test(name) ? 'application/pdf' : '');
  return list.some((a) => (a.startsWith('.') ? name.endsWith(a) : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : a === type || (type === 'image/*' && a.startsWith('image/'))));
}

function uuid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  c?.getRandomValues?.(new Uint8Array(16)).forEach((x, i) => { b[i] = x; });
  b[6] = (b[6]! & 15) | 64; b[8] = (b[8]! & 63) | 128;
  const h = b.map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export interface Options {
  senders: Record<string, Sender>;
  finishers?: Record<string, Finisher>;
  words?: Partial<Words>;
}
export interface Device {
  store: Store;
  now?: () => number;
  online?: () => boolean;
  /** Is this still the person signed in on the device? Another tab may have changed it. */
  current?: (owner: string) => boolean;
  /** Tells the device who is signed in; null when they signed out. */
  setCurrent?: (owner: string | null) => void;
  /** A photo made smaller before it is sent. */
  prepare?: (file: Source, words: Words) => Promise<Source>;
  /** A file held in memory only is done with: its temporary copy can go. */
  release?: (file: Source) => void;
}
export interface AddInput {
  group: string; file: Source; sender: string; args?: Record<string, string>; name?: string;
  limit?: Limit; shrink?: boolean; keep?: boolean; alone?: boolean;
}

export class Outbox {
  jobs: Job[] = [];
  finishes: Finish[] = [];
  /** goes up on every change (for useSyncExternalStore) */
  rev = 0;
  user: string | null = null;
  /** files on their way at once */
  parallel = 3;
  words: Words;
  private opt: Options; private dev: Device;
  private listeners = new Set<() => void>();
  private savedListeners = new Set<(group: string) => void>();
  private running = new Map<string, AbortController>();
  private gone = new Set<string>();
  private shown = new Map<string, number>();
  private chain: Promise<unknown> = Promise.resolve();
  private last = 0;

  constructor(opt: Options, dev: Device) { this.opt = opt; this.dev = dev; this.words = { ...WORDS, ...opt.words }; }

  private now(): number { return (this.dev.now ?? Date.now)(); }
  private mine(): boolean { return this.user !== null && (this.dev.current?.(this.user) ?? true); }
  on(l: () => void): () => void { this.listeners.add(l); return () => { this.listeners.delete(l); }; }
  /** Does the brand's queue know this sender and this save? */
  handles(sender: string, kind?: string): boolean { return !!this.opt.senders[sender] && (kind === undefined || !!this.opt.finishers?.[kind]); }
  /** Called when a waiting save went through, or when files that need no save have all arrived: read the page again. */
  onSaved(l: (group: string) => void): () => void { this.savedListeners.add(l); return () => { this.savedListeners.delete(l); }; }
  private emit(): void { this.rev += 1; for (const l of this.listeners) l(); }

  // writes and reads of the device go one after another, so a late write never brings back what was removed
  private queue<T>(fn: () => Promise<T>): Promise<T> { const p = this.chain.then(fn); this.chain = p.catch(() => undefined); return p; }
  private save(x: Job | Finish): Promise<void> {
    return this.queue(async () => {
      if (!x.keep || !this.mine() || x.owner !== this.user) return;
      const job = 'sender' in x;
      if (!(job ? (this.jobs as Array<Job | Finish>) : this.finishes).includes(x)) return;
      const e = (job ? { ...x, t: 'job', state: x.state === 'sending' ? 'waiting' : x.state, file: x.state === 'done' ? null : x.file, progress: undefined }
        : { ...x, t: 'finish', state: x.state === 'running' ? 'waiting' : x.state }) as Entry;
      // a full device keeps nothing: the file still goes out from memory
      try { await this.dev.store.put(e); } catch { x.keep = false; this.emit(); }
    });
  }
  private take(out: (j: Job) => boolean): void {
    for (const j of this.jobs) if (out(j) && !j.keep && j.file) this.dev.release?.(j.file);
    this.jobs = this.jobs.filter((j) => !out(j));
  }
  private forgetIds(ids: string[]): Promise<void> {
    for (const id of ids) { this.gone.add(id); this.running.get(id)?.abort(); }
    return this.queue(() => this.dev.store.del(ids)).catch(() => undefined);
  }
  private drop(): void {
    for (const c of this.running.values()) c.abort();
    this.running = new Map(); this.take(() => true); this.finishes = []; this.user = null;
  }

  /**
   * Who is signed in, as an opaque key (the account's id). Another person's files on this device are deleted. null (the
   * session ended) stops sending and hides everything; the same person signing in again carries on.
   */
  async setUser(owner: string | null): Promise<void> {
    if (owner !== null && !opaque(owner)) throw new Error('uploads: the user key must be an opaque id');
    if (owner !== this.user) {
      this.drop(); this.user = owner;
      if (owner !== null) this.dev.setCurrent?.(owner);
      this.emit();
    }
    await this.load();
  }
  /** The person signed out: nothing of theirs is sent, shown or kept on the device. */
  async signOut(): Promise<void> {
    this.drop(); this.dev.setCurrent?.(null); this.emit();
    await this.queue(() => this.dev.store.wipe()).catch(() => undefined);
  }

  /** What an earlier visit or a closed tab left joins the queue. */
  async load(): Promise<void> {
    const owner = this.user;
    await this.queue(async () => {
      const got = await this.dev.store.claim(owner, this.now() - WEEK).catch(() => [] as Entry[]);
      if (!owner || owner !== this.user || !got.length) return;
      for (const e of got) {
        if (e.owner !== owner || this.gone.has(e.id)) continue;
        if (e.t === 'job') { const { t, ...j } = e; void t; if (!this.jobs.some((x) => x.id === j.id)) this.jobs.push(j); }
        else { const { t, ...f } = e; void t; if (!this.finishes.some((x) => x.id === f.id)) this.finishes.push(f); }
      }
      this.jobs.sort((a, b) => a.born - b.born);
      this.emit();
    });
    this.run();
  }

  /** Puts a file in the queue. Answers its id, or null when no one is signed in on this device any more. */
  add(i: AddInput): string | null {
    if (!opaque(i.group)) throw new Error('uploads: a group is an id, never a name, address or phone number');
    if (!this.mine()) { if (this.user !== null) { this.drop(); this.emit(); } return null; }
    this.last = Math.max(this.now(), this.last + 1);   // files picked together keep their order
    const job: Job = { id: uuid(), group: i.group, owner: this.user!, keep: i.keep ?? true, tries: 0, after: 0, born: this.last, file: i.file,
      name: i.name ?? i.file.name ?? '', type: i.file.type, sender: i.sender, args: i.args ?? {}, limit: i.limit ?? {}, shrink: i.shrink ?? true, alone: i.alone ?? false, state: 'waiting' };
    this.jobs.push(job);
    this.emit();
    void this.save(job);
    this.run();
    return job.id;
  }

  /** The save that waits for a group's files: those in the queue now. It replaces an earlier one that has not run. */
  finishWhenSent(i: { group: string; kind: string; args: unknown; label: string; href: string; keep?: boolean }): string | null {
    if (!opaque(i.group)) throw new Error('uploads: a group is an id, never a name, address or phone number');
    if (!this.mine()) return null;
    const going = this.finishes.find((f) => f.group === i.group && f.state === 'running');
    const ids = this.group(i.group).filter((j) => !j.alone && !going?.ids.includes(j.id)).map((j) => j.id);
    // Save tapped twice is one save
    if (going && !ids.length && going.kind === i.kind && JSON.stringify(going.args) === JSON.stringify(i.args)) return going.id;
    const old = this.finishes.filter((f) => f.group === i.group && f.state !== 'running').map((f) => f.id);
    const f: Finish = { ...i, id: uuid(), owner: this.user!, keep: i.keep ?? true, tries: 0, after: 0, born: this.now(), ids, state: 'waiting' };
    this.finishes = [...this.finishes.filter((x) => !old.includes(x.id)), f];
    this.emit();
    void this.save(f);
    if (old.length) void this.forgetIds(old);
    this.run();
    return f.id;
  }

  /** A picker on the screen shows its own files: the tray leaves them to it. Call the answer when the picker goes. */
  show(group: string): () => void {
    this.shown.set(group, (this.shown.get(group) ?? 0) + 1); this.emit();
    return () => { const n = (this.shown.get(group) ?? 1) - 1; if (n) this.shown.set(group, n); else this.shown.delete(group); this.emit(); };
  }
  /** What the tray says: files of pickers not on the screen, and the saves, those that need the person apart. */
  tray(): { going: Job[]; refused: Job[]; waiting: Finish[]; bad: Finish[] } {
    const jobs = this.jobs.filter((j) => !this.shown.has(j.group));
    const bad = this.finishes.filter((f) => f.state === 'refused' || (f.state === 'waiting' && this.lost(f) > 0));
    return { going: jobs.filter((j) => j.state === 'waiting' || j.state === 'sending'), refused: jobs.filter((j) => j.state === 'refused'), waiting: this.finishes.filter((f) => !bad.includes(f)), bad };
  }
  /** The line under a picker. */
  line(group: string): string {
    const all = this.group(group), sent = all.filter((j) => j.state === 'done').length, bad = all.filter((j) => j.state === 'refused').length;
    if (!all.length) return '';
    return [sent + bad < all.length ? this.words.progress(sent, all.length) : sent ? this.words.allSent(sent) : '', bad ? this.words.needs(bad) : ''].filter(Boolean).join(' ');
  }

  group(group: string): Job[] { return this.jobs.filter((j) => j.group === group); }
  results(group: string): Result[] { return this.group(group).flatMap((j) => (j.state === 'done' && j.result ? [j.result] : [])); }
  unsent(group: string): number { return this.group(group).filter((j) => j.state !== 'done').length; }
  /** Files a save waits for that are no longer on the device (memory only, a week old, or the device was full). */
  lost(f: Finish): number { return f.ids.filter((id) => !this.jobs.some((j) => j.id === id)).length; }
  /** Files that a reload or a closed page would lose. */
  volatile(): number { return this.jobs.filter((j) => !j.keep && j.state !== 'done').length; }

  /** The person takes one file away: the save no longer waits for it. */
  remove(id: string): void {
    this.take((j) => j.id === id);
    for (const f of this.finishes) if (f.state !== 'running' && f.ids.includes(id)) { f.ids = f.ids.filter((x) => x !== id); void this.save(f); }
    void this.forgetIds([id]);
    this.emit(); this.run();
  }
  /** The person accepts that lost files stay out of the save. */
  saveWithout(finishId: string): void {
    const f = this.finishes.find((x) => x.id === finishId && x.state !== 'running'); if (!f) return;
    f.ids = f.ids.filter((id) => this.jobs.some((j) => j.id === id));
    void this.save(f); this.emit(); this.run();
  }
  /** The person gives a save up, with its files. */
  discard(finishId: string): void {
    const f = this.finishes.find((x) => x.id === finishId && x.state !== 'running'); if (!f) return;
    this.finishes = this.finishes.filter((x) => x !== f); this.take((j) => f.ids.includes(j.id));
    void this.forgetIds([f.id, ...f.ids]); this.emit(); this.run();
  }
  /** A group is finished with: saved by the form itself, or thrown away. */
  clear(group: string): void {
    const ids = [...this.group(group), ...this.finishes.filter((f) => f.group === group)].map((x) => x.id);
    if (!ids.length) return;
    this.take((j) => j.group === group); this.finishes = this.finishes.filter((f) => f.group !== group);
    void this.forgetIds(ids); this.emit(); this.run();
  }

  /** Retry one file or save by its id, or every refused one of a group. */
  retry(target: string): void {
    for (const x of [...this.jobs, ...this.finishes]) {
      if (x.state === 'refused' && (x.id === target || x.group === target)) { x.state = 'waiting'; x.after = 0; x.tries = 0; x.error = undefined; void this.save(x); }
    }
    this.emit(); this.run();
  }
  /** The connection is back or the app is open again: nothing waits out its pause. */
  wake(): void { for (const x of [...this.jobs, ...this.finishes]) x.after = 0; this.run(); }

  /** Starts whatever can start. Safe to call at any time. */
  run(): void {
    if (this.user === null) return;
    if (!this.mine()) { this.drop(); this.emit(); return; }
    const old = [...this.jobs, ...this.finishes].filter((x) => x.born < this.now() - WEEK && !(x.state === 'sending' || x.state === 'running')).map((x) => x.id);
    if (old.length) {
      this.take((x) => old.includes(x.id)); this.finishes = this.finishes.filter((x) => !old.includes(x.id));
      void this.forgetIds(old); this.emit();
    }
    if (!(this.dev.online?.() ?? true)) return;
    for (const j of this.jobs) {
      if (this.running.size >= this.parallel) break;
      if (j.state === 'waiting' && j.after <= this.now() && this.opt.senders[j.sender]) void this.send(j);
    }
    for (const f of this.finishes) {
      if (f.state === 'waiting' && f.after <= this.now() && this.opt.finishers?.[f.kind] && f.ids.every((id) => this.jobs.some((j) => j.id === id && j.state === 'done'))) void this.finish(f);
    }
  }

  private fail(x: Job | Finish, e: unknown): void {
    if (e instanceof Refused) { x.state = 'refused'; x.error = e.message || this.words.refused; void this.save(x); return; }
    x.state = 'waiting'; x.tries += 1; x.after = this.now() + backoff(x.tries); x.error = this.words.offline;
  }

  private async send(j: Job): Promise<void> {
    const stop = new AbortController();
    const running = this.running;   // signing out starts a new map: a late answer never touches the next person's
    running.set(j.id, stop); j.state = 'sending'; j.progress = 0; this.emit();
    const here = () => this.jobs.includes(j);
    try {
      let file = j.file;
      if (!file) throw new Refused(this.words.gone);
      if (!file.size) throw new Refused(this.words.empty);
      if (!accepts(j.limit.accept, { type: file.type, name: j.name })) throw new Refused(this.words.type);
      if (j.shrink && this.dev.prepare) file = await this.dev.prepare(file, this.words);
      if (j.limit.bytes && file.size > j.limit.bytes) throw new Refused(this.words.big(Math.max(1, Math.floor(j.limit.bytes / 1024 / 1024))));
      if (!here() || !this.mine()) return;
      const progress = (share: number) => {
        const p = Math.min(99, Math.floor(share * 100));
        if (here() && p >= (j.progress ?? 0) + 5) { j.progress = p; this.emit(); }
      };
      const result = await this.opt.senders[j.sender]!({ ...j, file }, { key: j.id, signal: stop.signal, progress });
      if (!here()) return;
      j.result = result; j.state = 'done'; j.error = undefined;
      if (j.alone) this.settle(j.group); else void this.save(j);
    } catch (e) { if (here()) this.fail(j, e); } finally {
      running.delete(j.id);
      this.emit(); this.run();
    }
  }

  // files that need no save leave together, so the page lists them once and not twice
  private settle(group: string): void {
    const all = this.group(group).filter((j) => j.alone);
    for (const j of all) if (j.state === 'done') void this.queue(() => this.dev.store.del([j.id])).catch(() => undefined);
    if (all.some((j) => j.state === 'waiting' || j.state === 'sending')) return;
    const ids = all.filter((j) => j.state === 'done').map((j) => j.id);
    if (!ids.length) return;
    this.take((j) => ids.includes(j.id));
    for (const l of this.savedListeners) l(group);
  }

  private async finish(f: Finish): Promise<void> {
    f.state = 'running'; this.emit();
    const here = () => this.finishes.includes(f);
    try {
      const results = f.ids.map((id) => this.jobs.find((j) => j.id === id)!.result ?? {});
      await this.opt.finishers![f.kind]!(f.args, results, { key: f.id });
      if (!here()) return;
      this.finishes = this.finishes.filter((x) => x !== f);
      this.take((j) => f.ids.includes(j.id));   // only its own: a photo added meanwhile stays
      void this.forgetIds([f.id, ...f.ids]);
      for (const l of this.savedListeners) l(f.group);
    } catch (e) { if (here()) this.fail(f, e); } finally { this.emit(); this.run(); }
  }
}
