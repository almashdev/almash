import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storeOnce, uploadKey, uploadObjectKey, type Rpc } from './server.ts';

const fileId = '0f8fad5b-d9cb-469f-a165-70867728950e';
// a stand-in for the functions of sql/uploads.sql.tmpl, which sql/tests/46_uploads.sql checks
function table(): Rpc {
  const m = new Map<string, { answer: unknown }>();
  return (async (fn: string, a: Record<string, unknown>) => {
    const k = `${a.p_owner}|${a.p_place}|${a.p_key}`, r = m.get(k);
    if (fn === 'upload_claim') { if (!r) { m.set(k, { answer: null }); return { state: 'new', try: 1 }; } return r.answer ? { state: 'done', answer: r.answer } : { state: 'busy' }; }
    if (fn === 'upload_done') { r!.answer ??= a.p_answer; return r!.answer; }
    m.delete(k); return null;
  }) as Rpc;
}
const o = { owner: 'u-1', place: 'photo', key: fileId };

test('a retry stores nothing twice and gets the first answer', async () => {
  const rpc = table(); let stored = 0;
  const run = () => storeOnce(rpc, o, async () => { stored += 1; return { path: `p${stored}` }; });
  assert.deepEqual(await run(), { ok: true, answer: { path: 'p1' }, again: false });
  assert.deepEqual(await run(), { ok: true, answer: { path: 'p1' }, again: true });
  assert.equal(stored, 1);
  await storeOnce(rpc, { ...o, owner: 'u-2' }, async () => { stored += 1; return {}; });
  assert.equal(stored, 2, 'another person with the same key gets nothing of the first');
});

test('two at the same time: one stores, the other is told to come back', async () => {
  const rpc = table(); let stored = 0;
  const run = () => storeOnce(rpc, o, async () => { stored += 1; await new Promise((r) => setTimeout(r, 5)); return { n: 1 }; });
  const r = await Promise.all([run(), run()]);
  assert.deepEqual([stored, r.filter((x) => x.ok).length], [1, 1]);
});

test('a failed store lets the key go, with the error passed on', async () => {
  const rpc = table();
  await assert.rejects(storeOnce(rpc, o, async () => { throw new Error('disk'); }), /disk/);
  assert.equal((await storeOnce(rpc, o, async () => ({ n: 2 }))).ok, true);
});

test('the key is read strictly, and the same key always gives the same place, never the person', () => {
  assert.equal(uploadKey(new Headers({ 'Idempotency-Key': fileId })), fileId);
  for (const bad of ['', '../../etc', 'pat@example.test', null]) assert.equal(uploadKey(bad), null);
  const at = uploadObjectKey('checkins/42', 'u-1', fileId, 'jpg');
  assert.equal(at, uploadObjectKey('checkins/42/', 'u-1', fileId, 'jpg'));
  assert.notEqual(at, uploadObjectKey('checkins/42', 'u-2', fileId, 'jpg'));
  assert.notEqual(uploadObjectKey('a', 'u-1', null, 'jpg'), uploadObjectKey('a', 'u-1', null, 'jpg'));
  assert.match(at, /^checkins\/42\/[0-9a-f]{40}\.jpg$/);
  assert.throws(() => uploadObjectKey('../x', 'u-1', fileId, 'jpg')); assert.throws(() => uploadObjectKey('a', 'u-1', fileId, 'j/g'));
});
