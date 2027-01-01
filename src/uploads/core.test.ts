import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accepts, backoff, opaque, Outbox, Refused, WEEK, type Device, type Finisher, type Result, type Sender, type Store } from './core.ts';
import { IDLE, tabStore, type Row, type Rows } from './store.ts';
import { readAnswer } from './answer.ts';
import { fitScale, isPhoto } from './shrink.ts';

// one browser: a table of rows shared by its tabs, the open tabs, and who is signed in
function browser() {
  const map = new Map<string, Row>();
  const open = new Set<string>();
  const b = { map, open, who: null as string | null, now: 1_800_000_000_000, online: true, full: false };
  const copy = (r: Row): Row => ({ ...r, ...('ids' in r ? { ids: [...r.ids] } : {}) });
  const rows: Rows = {
    all: async () => [...map.values()].map(copy),
    async change(fn) { const c = fn([...map.values()].map(copy)); c.del?.forEach((i) => map.delete(i)); c.put?.forEach((r) => map.set(r.id, copy(r))); return c.out; },
    async put(r) { if (b.full) throw new Error('quota'); map.set(r.id, copy(r)); },
    async del(ids) { ids.forEach((i) => map.delete(i)); },
    async wipe() { map.clear(); }
  };
  let n = 0;
  function tab(send: Sender, save?: Finisher, more: Partial<Device> = {}, locks = true) {
    const name = `t${++n}`; open.add(name);
    const store: Store = tabStore(rows, name, { now: () => b.now, open: async () => (locks ? new Set(open) : null) });
    const box = new Outbox({ senders: { s: send }, finishers: { save: save ?? (async () => {}) } }, {
      store, now: () => b.now, online: () => b.online, current: (o) => b.who === o, setCurrent: (o) => { b.who = o; }, ...more });
    return { box, name, close() { open.delete(name); box.jobs = []; box.finishes = []; box.user = null; } };
  }
  return Object.assign(b, { tab });
}
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const file = (name = 'IMG_1.jpg', type = 'image/jpeg', size = 100) => ({ name, type, size });
const add = (box: Outbox, o: Partial<Parameters<Outbox['add']>[0]> = {}) => box.add({ group: 'g:1', file: file(), sender: 's', ...o });
const finish = (box: Outbox, args: unknown = {}) => box.finishWhenSent({ group: 'g:1', kind: 'save', args, label: 'Check-in', href: '/x' });
function gate() { let open!: () => void; const wait = new Promise<void>((r) => { open = r; }); return { open, wait }; }
const A = 'acct-a1', B = 'acct-b2';

test('a save runs only when every photo has arrived, once, with what arrived in the order picked', async () => {
  const b = browser(), g = gate(), saved: Result[][] = [];
  const { box } = b.tab(async (j) => { await g.wait; return { n: j.name }; }, async (_a, r) => { saved.push(r); });
  await box.setUser(A);
  for (const n of ['1', '2', '3', '4', '5']) add(box, { name: n });
  finish(box);
  await tick();
  assert.equal(saved.length, 0, 'nothing is saved while photos are on their way');
  assert.equal(box.jobs.filter((j) => j.state === 'sending').length, 3, 'three at a time');
  g.open(); await tick();
  assert.deepEqual(saved.map((r) => r.map((x) => x.n)), [['1', '2', '3', '4', '5']]);
  assert.equal(b.map.size, 0, 'nothing is left on the device');
});

test('a refused file stays with its reason and holds the save until Retry works or the person removes it', async () => {
  const b = browser(), saved: number[] = [];
  let ok = false;
  const { box } = b.tab(async (j) => { if (j.name === 'bad' && !ok) throw new Refused('Only the crew can add photos.'); return {}; }, async (_a, r) => { saved.push(r.length); });
  await box.setUser(A);
  add(box); const bad = add(box, { name: 'bad' })!; finish(box);
  await tick(); b.now += 3_600_000; box.wake(); await tick();
  const j = box.jobs.find((x) => x.id === bad)!;
  assert.deepEqual([j.state, j.error, saved.length], ['refused', 'Only the crew can add photos.', 0]);
  ok = true; box.retry(bad); await tick();
  assert.deepEqual(saved, [2], 'Retry');
  ok = false; add(box); const again = add(box, { name: 'bad' })!; finish(box); await tick();
  assert.deepEqual(saved, [2]);
  box.remove(again); await tick();
  assert.deepEqual(saved, [2, 1], 'Remove');
});

test('too big, wrong type and empty are refused before anything is sent, and the size counts after a photo is made smaller', async () => {
  const b = browser(); let sent = 0;
  const { box } = b.tab(async () => { sent += 1; return {}; }, undefined, { prepare: async (f) => (f.type === 'image/jpeg' ? { ...f, size: 50 } : f) });
  await box.setUser(A);
  const MB = 1024 * 1024, limit = { bytes: MB, accept: 'image/*,application/pdf' };
  add(box, { limit, file: file('a.zip', 'application/zip') });
  add(box, { limit, file: file('a.jpg', 'image/jpeg', 0) });
  add(box, { limit, file: file('scan.pdf', 'application/pdf', 2 * MB) });
  add(box, { limit, file: file('big.jpg', 'image/jpeg', 9 * MB) });
  await tick();
  assert.deepEqual(box.jobs.map((j) => j.error), ['This kind of file cannot be used here.', 'That file is empty. Choose another one.', 'The file is over 1 MB. Choose a smaller one.', undefined]);
  assert.equal(sent, 1);
});

test('a lost connection is tried again by itself with the same key, and at once when the connection is back', async () => {
  const b = browser(), keys: string[] = [];
  const { box } = b.tab(async (_j, c) => { keys.push(c.key); if (keys.length < 3) throw new Error('lost'); return {}; });
  await box.setUser(A);
  add(box); await tick();
  box.run(); await tick();
  assert.equal(keys.length, 1, 'it waits first');
  b.now += 2_001; box.run(); await tick();
  b.online = false; box.wake(); await tick();
  assert.equal(keys.length, 2, 'offline: nothing is tried');
  b.online = true; box.wake(); await tick();
  assert.equal(keys.length, 3); assert.equal(new Set(keys).size, 1);
  assert.equal(box.jobs[0]!.state, 'done');
  assert.deepEqual([backoff(1), backoff(2), backoff(20)], [2000, 4000, 60000]);
});

test('a save that got no answer is tried again with the same key; Save tapped twice is one save', async () => {
  const b = browser(), keys: string[] = [], g = gate();
  const { box } = b.tab(async () => ({}), async (_a, _r, c) => { keys.push(c.key); if (keys.length === 1) throw new Error('lost'); await g.wait; });
  await box.setUser(A);
  add(box); finish(box); await tick();
  b.now += 2_001; box.run(); await tick();
  finish(box); await tick();
  g.open(); await tick();
  assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  assert.equal(box.finishes.length, 0);
});

test('a photo added while the save runs is not lost with it', async () => {
  const b = browser(), g = gate(), saved: number[] = [];
  const { box } = b.tab(async () => ({}), async (_a, r) => { saved.push(r.length); await g.wait; });
  await box.setUser(A);
  add(box); finish(box); await tick();
  const late = add(box); await tick();
  g.open(); await tick();
  assert.deepEqual(box.jobs.map((j) => [j.id, j.state]), [[late, 'done']]);
  finish(box, { second: 1 }); await tick();
  assert.deepEqual(saved, [1, 1]);
});

test('a reload loses nothing: files and the save carry on with the same keys', async () => {
  const b = browser(); b.online = false;
  const one = b.tab(async () => ({}));
  await one.box.setUser(A);
  const ids = [add(one.box, { name: '1' }), add(one.box, { name: '2' })]; finish(one.box, { n: 7 }); await tick();
  one.close(); b.online = true;
  const keys: string[] = [], saved: unknown[] = [];
  const two = b.tab(async (_j, c) => { keys.push(c.key); return {}; }, async (a, r) => { saved.push([a, r.length]); });
  await two.box.setUser(A); await tick();
  assert.deepEqual(keys, ids); assert.deepEqual(saved, [[{ n: 7 }, 2]]);
});

test('two tabs never send the same file: not while the first is open, and once only when two take over from a closed one', async () => {
  const b = browser(), sent: string[] = [], g = gate();
  const send: Sender = async (j) => { sent.push(j.id); await g.wait; return {}; };
  const one = b.tab(send), two = b.tab(send), three = b.tab(send);
  await one.box.setUser(A);
  add(one.box); add(one.box); await tick();
  await Promise.all([two.box.setUser(A), three.box.setUser(A)]); await tick();
  assert.equal(sent.length, 2, 'the first tab is open: its files are its own');
  one.close();
  await Promise.all([two.box.load(), three.box.load()]); await tick();
  assert.equal(sent.length, 4, 'each file is taken over by one tab');
  assert.equal(two.box.jobs.length + three.box.jobs.length, 2);
  g.open(); await tick();
});

test('the rows are read before the open tabs, so a tab that has just opened keeps its files', async () => {
  const b = browser(), order: string[] = [];
  const row = { id: 'x', tab: 'new', at: b.now, born: b.now, owner: A, t: 'job' } as unknown as Row;
  const rows = { all: async () => { order.push('rows'); return []; }, change: async (fn: (r: Row[]) => { out: unknown }) => fn([row]).out } as unknown as Rows;
  const got = await tabStore(rows, 'me', { now: () => b.now, open: async () => { order.push('tabs'); return new Set(['me']); } }).claim(A, 0);
  assert.deepEqual([order, got], [['rows', 'tabs'], []]);
});

test('a browser without tab locks takes over only what has been still for two minutes', async () => {
  const b = browser(); b.online = false;
  const one = b.tab(async () => ({}), undefined, {}, false);
  await one.box.setUser(A); add(one.box); await tick();
  const two = b.tab(async () => ({}), undefined, {}, false);
  await two.box.setUser(A); assert.equal(two.box.jobs.length, 0);
  b.now += IDLE + 1; await two.box.load(); assert.equal(two.box.jobs.length, 1);
});

test('signing out stops sending, shows nothing and leaves nothing on the device', async () => {
  const b = browser(); let stopped = false, saved = 0;
  const { box } = b.tab((_j, c) => new Promise((_res, rej) => { c.signal.addEventListener('abort', () => { stopped = true; rej(new Error('stopped')); }); }), async () => { saved += 1; });
  await box.setUser(A);
  add(box); finish(box); await tick();
  assert.equal(b.map.size, 2);
  await box.signOut(); await tick();
  assert.deepEqual([stopped, box.jobs.length, box.finishes.length, b.map.size, saved], [true, 0, 0, 0, 0]);
  assert.equal(add(box), null, 'nothing is taken from a signed out person');
});

test('another person on the same device never sends or sees the first person\'s files, and they are deleted', async () => {
  const b = browser(); b.online = false; const sent: string[] = [];
  const one = b.tab(async () => ({}));
  await one.box.setUser(A); add(one.box); finish(one.box); await tick();
  one.close(); b.online = true;
  const two = b.tab(async (j) => { sent.push(j.owner); return {}; }, async () => { sent.push('save'); });
  await two.box.setUser(B); await tick();
  assert.deepEqual([sent, two.box.jobs.length, two.box.finishes.length, b.map.size], [[], 0, 0, 0]);
});

test('signing in as someone else in one tab stops the first person\'s files in the other', async () => {
  const b = browser(), sent: string[] = []; b.online = false;
  const one = b.tab(async (j) => { sent.push(j.owner); return {}; });
  await one.box.setUser(A); add(one.box); await tick();
  const two = b.tab(async (j) => { sent.push(j.owner); return {}; });
  await two.box.setUser(B); b.online = true;
  one.box.wake(); await tick();
  assert.deepEqual([sent, one.box.jobs.length, one.box.user, b.map.size], [[], 0, null, 0]);
  assert.equal(add(one.box), null);
});

test('a file made smaller while someone else signs in is not sent', async () => {
  const b = browser(), g = gate(); let sent = 0;
  const { box } = b.tab(async () => { sent += 1; return {}; }, undefined, { prepare: async (f) => { await g.wait; return f; } });
  await box.setUser(A); add(box); await tick();
  b.who = B; g.open(); await tick();
  assert.equal(sent, 0);
});

test('a session that ran out hides and holds the files; the same person signing in again carries on', async () => {
  const b = browser(); let sent = 0; b.online = false;
  const { box } = b.tab(async () => { sent += 1; return {}; });
  await box.setUser(A); add(box); await tick();
  await box.setUser(null); b.online = true; box.wake(); await tick();
  assert.deepEqual([sent, box.jobs.length], [0, 0]);
  await box.setUser(A); await tick();
  assert.equal(sent, 1);
});

test('an identity document stays in memory; after a reload its save is not run without it and says so', async () => {
  const b = browser(); b.online = false; const freed: string[] = []; let saved = 0;
  const one = b.tab(async () => ({}), undefined, { release: (f) => { freed.push(f.name!); } });
  await one.box.setUser(A);
  add(one.box, { keep: false, file: file('licence.jpg') }); add(one.box); finish(one.box); await tick();
  assert.equal(JSON.stringify([...b.map.values()]).includes('licence'), false);
  assert.equal(one.box.volatile(), 1, 'the page warns before it closes');
  one.close(); b.online = true;
  const two = b.tab(async () => ({}), async () => { saved += 1; });
  await two.box.setUser(A); await tick();
  assert.equal(saved, 0); assert.equal(two.box.lost(two.box.finishes[0]!), 1);
  two.box.saveWithout(two.box.finishes[0]!.id); await tick();
  assert.equal(saved, 1);
  await one.box.setUser(A); b.online = false; const id = add(one.box, { keep: false, file: file('licence.jpg') })!; one.box.remove(id);
  assert.deepEqual(freed, ['licence.jpg']);
});

test('a full device still sends from memory, and warns before the page closes', async () => {
  const b = browser(); b.full = true; b.online = false; let sent = 0;
  const { box } = b.tab(async () => { sent += 1; return {}; });
  await box.setUser(A); add(box); await tick();
  assert.equal(box.volatile(), 1);
  b.online = true; box.wake(); await tick();
  assert.equal(sent, 1);
});

test('entries older than a week are deleted, on the device and in a page left open', async () => {
  const b = browser(); b.online = false; let saved = 0;
  const one = b.tab(async () => ({}), async () => { saved += 1; });
  await one.box.setUser(A); add(one.box); await tick();
  b.now += WEEK - 1000; finish(one.box); await tick();
  assert.equal(one.box.jobs.length, 1);
  b.now += 2000; one.box.run(); await tick();
  assert.deepEqual([one.box.jobs.length, b.map.size], [0, 1], 'the save is newer: it stays and says what is missing');
  b.online = true; one.box.wake(); await tick(); assert.equal(saved, 0);
  one.close(); b.now += WEEK;
  await b.tab(async () => ({})).box.setUser(null);
  assert.equal(b.map.size, 0, 'also when no one is signed in');
});

test('the tray leaves a file to the picker on the screen and takes it over when the person moves on', async () => {
  const b = browser();
  const { box } = b.tab(async () => { throw new Refused('No.'); });
  await box.setUser(A); const hide = box.show('g:1'); add(box); await tick();
  assert.equal(box.tray().refused.length, 0); assert.equal(box.line('g:1'), '1 not sent. Retry or remove it.');
  hide(); assert.equal(box.tray().refused.length, 1);
});

test('a removed file never comes back from the device', async () => {
  const b = browser(); b.online = false;
  const { box } = b.tab(async () => ({}));
  await box.setUser(A); const id = add(box)!; await tick();
  const reading = box.load(); box.remove(id);   // while the device is being read
  await reading; await box.load();
  assert.deepEqual([box.jobs.length, b.map.size], [0, 0]);
});

test('files that need no save leave together and tell the page once', async () => {
  const b = browser(), told: string[] = [];
  const { box } = b.tab(async () => ({}));
  box.onSaved((g) => { told.push(g); });
  await box.setUser(A);
  for (let i = 0; i < 5; i++) add(box, { alone: true });
  await tick();
  assert.deepEqual([told, box.jobs.length, b.map.size], [['g:1'], 0, 0]);
});

test('no name, address or phone number in keys, groups or logs', async () => {
  for (const ok of ['0f8fad5b-d9cb-469f-a165-70867728950e', 'checkin:12345678-1234-4123-8123-123456789012', 'review:1042', 'guest-x1']) assert.ok(opaque(ok), ok);
  for (const no of ['pat@example.test', 'Pat Example', '+15550100123', '555-010-0123', 'lead:5550100123', '1 Main St', '']) assert.ok(!opaque(no), no);
  const b = browser(); b.online = false; const { box } = b.tab(async () => ({}));
  await assert.rejects(box.setUser('pat@example.test'));
  await box.setUser(A);
  assert.throws(() => add(box, { group: 'pat@example.test' }));
  add(box, { file: file('Pat Example licence.jpg') }); finish(box); await tick();
  for (const id of b.map.keys()) assert.match(id, /^[0-9a-f-]{36}$/);
  const here = import.meta.dirname, app = join(here, '../native-app');
  const src = [...readdirSync(here).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => join(here, f)), join(app, 'uploads-logic.ts'), join(app, 'rn/uploads.ts'), join(app, 'rn/UploadParts.tsx')];
  for (const f of src) assert.ok(!/console\./.test(readFileSync(f, 'utf8')), `${f} writes a log`);
});

test('an accept list is read like an input reads it', () => {
  assert.ok(accepts('image/*', { type: '', name: 'IMG_1.HEIC' }));
  assert.ok(accepts('image/jpeg,.pdf', { type: 'application/pdf', name: 'a.pdf' }));
  assert.ok(!accepts('image/jpeg,image/png', { type: 'application/pdf', name: 'a.pdf' }));
  assert.ok(accepts(undefined, { type: 'x/y' }));
});

test('a server answer: result, refusal in its own words, sign in, busy, or a page that is no answer', () => {
  const w = { refused: 'No.', signIn: 'Sign in.' };
  assert.deepEqual(readAnswer(200, '{"ok":true,"path":"a"}', w), { ok: true, path: 'a' });
  assert.deepEqual(readAnswer(200, '{"ok":true,"data":{"path":"a"}}', w), { path: 'a' });
  const said = (s: number, t: string) => { try { readAnswer(s, t, w); return 'ok'; } catch (e) { return e instanceof Refused ? e.message : 'again'; } };
  assert.equal(said(403, '{"ok":false,"message":"Only the crew can add photos."}'), 'Only the crew can add photos.');
  assert.equal(said(400, '{"error":"not_allowed"}'), 'No.');
  assert.equal(said(401, '{}'), 'Sign in.');
  assert.equal(said(413, '<html>'), 'No.');
  assert.equal(said(200, '<html>'), 'No.');
  for (const s of [0, 429, 500, 503]) assert.equal(said(s, '{"message":"Too many at once."}'), 'again');
});

test('photos are made smaller, small ones and other files are not', () => {
  assert.equal(fitScale(4032, 3024), 2000 / 4032); assert.equal(fitScale(1200, 800), 1);
  assert.ok(isPhoto({ type: 'image/heic' }) && isPhoto({ type: '', name: 'a.HEIC' }));
  assert.ok(!isPhoto({ type: 'application/pdf' }) && !isPhoto({ type: 'image/svg+xml' }) && !isPhoto({ type: 'image/gif' }));
});
