import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Outbox, WEEK, type Sender } from '../uploads/core.ts';
import { fromAssets, phoneStore, type Fs } from './uploads-logic.ts';

function phone() {
  const disk = new Map<string, string>();
  // the same disk under another path, as after an app update
  const rel = (u: string) => u.replace(/^file:\/\/\/app\d\/Documents\//, '');
  const fs = (dir: string): Fs => ({
    documentDirectory: dir,
    async makeDirectoryAsync() {},
    async readDirectoryAsync(d) { return [...disk.keys()].filter((k) => k.startsWith(rel(d))).map((k) => k.slice(rel(d).length)); },
    async readAsStringAsync(u) { const v = disk.get(rel(u)); if (v === undefined) throw new Error('none'); return v; },
    async writeAsStringAsync(u, t) { disk.set(rel(u), t); },
    async copyAsync(o) { disk.set(rel(o.to), 'bytes'); },
    async deleteAsync(u) { for (const k of [...disk.keys()]) if (k === rel(u) || (u.endsWith('/') && k.startsWith(rel(u)))) disk.delete(k); }
  });
  const start = (send: Sender, o: { online?: boolean; dir?: string; now?: () => number } = {}) => {
    const store = phoneStore(fs(o.dir ?? 'file:///app1/Documents/'));
    return { store, box: new Outbox({ senders: { s: send } }, { store, online: () => o.online ?? true, now: o.now }) };
  };
  return { disk, start };
}
const tick = () => new Promise((r) => setTimeout(r, 10));
const pic = { uri: 'file:///cache/x.jpg', name: 'x.jpg', type: 'image/jpeg', size: 10 };

test('a picked photo survives an app that was closed and updated, then its copy goes', async () => {
  const p = phone(), one = p.start(async () => ({}), { online: false });
  await one.box.setUser('acct-a1');
  one.box.add({ group: 'job:1', sender: 's', file: await one.store.keep(pic) });
  await tick();
  assert.equal(p.disk.size, 2);
  let uri = '';
  const two = p.start(async (j) => { uri = j.file.uri!; return { path: 'a' }; }, { dir: 'file:///app2/Documents/' });
  await two.box.setUser('acct-a1'); await tick();
  assert.match(uri, /^file:\/\/\/app2\/Documents\/uploads\/f[a-z0-9-]+\.jpg$/);
  assert.equal(two.box.jobs[0]!.state, 'done');
  assert.deepEqual([...p.disk.keys()].filter((k) => k.endsWith('.jpg')), []);
});

test('signing out, or someone else signing in, leaves none of the first person\'s photos on the phone', async () => {
  for (const next of ['out', 'other']) {
    const p = phone(), one = p.start(async () => ({}), { online: false });
    await one.box.setUser('acct-a1');
    one.box.add({ group: 'job:1', sender: 's', file: await one.store.keep(pic) }); await tick();
    if (next === 'out') await one.box.signOut();
    else { const two = p.start(async () => { throw new Error('sent'); }); await two.box.setUser('acct-b2'); assert.equal(two.box.jobs.length, 0); }
    assert.equal(p.disk.size, 0, next);
  }
});

test('a week old, a half written entry and a copy that belongs to nothing are deleted; a fresh pick is not', async () => {
  const p = phone(), old = p.start(async () => ({}), { online: false, now: () => 1000 });
  await old.box.setUser('acct-a1');
  old.box.add({ group: 'job:1', sender: 's', file: await old.store.keep(pic) }); await tick();
  p.disk.set('uploads/half.json', '{"t":"jo'); p.disk.set('uploads/forphan.jpg', 'bytes');
  const two = p.start(async () => ({}), { online: false, now: () => 1000 + WEEK + 1 });
  await two.store.keep(pic);
  await two.box.setUser('acct-a1');
  assert.equal(p.disk.size, 1);
});

test('what the phone\'s picker answers becomes files, with a type when the phone gives none', () => {
  assert.deepEqual(fromAssets([{ uri: 'file:///c/a.HEIC' }, { uri: 'file:///c/b', fileName: 'b.jpeg', fileSize: 5 }]).map((f) => [f.type, f.size]), [['image/heic', 1], ['image/jpeg', 5]]);
});

// the app's own calls run only on a phone: this pins the options the owner's rule rests on
test('the library picker takes many, an iPhone gets its background transfer, and the key goes with the file', () => {
  const s = readFileSync(join(import.meta.dirname, 'rn/uploads.ts'), 'utf8');
  assert.match(s, /allowsMultipleSelection: room > 1, selectionLimit: room/);
  assert.match(s, /sessionType: fs\.FileSystemSessionType\.BACKGROUND/);
  assert.match(s, /'idempotency-key': key/);
});
