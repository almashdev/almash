import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendOne, type Told } from './push.ts';

const person = { business: 'ajar', staff_id: '11111111-1111-4111-8111-111111111111', email: 'robin@example.test', name: 'Robin Sample', role: 'sales', functions: [], mv: 4, status: 'active' as const };
const row = (o: Partial<Told> = {}): Told => ({ business: 'ajar', staff_id: person.staff_id, sid: null, ends: false, mark: 'm', person, ...o });
const sent = async (t: Told, refuse?: string) => {
  const calls: Array<[string, unknown]> = [];
  const error = await sendOne(t, async (path, body) => { calls.push([path, body]); return path === refuse ? { ok: false, code: 'timeout' } : { ok: true }; });
  return { calls, error };
};

test('an active person is one flat sync; one who left also has every session ended, by person', async () => {
  const { business: _, ...body } = person;
  assert.deepEqual(await sent(row()), { calls: [['/staff/sync', body]], error: null });
  assert.deepEqual(await sent(row({ person: { ...person, status: 'ended' } })), { calls: [['/staff/sync', { ...body, status: 'ended' }], ['/staff/revoke', { staff_id: person.staff_id }]], error: null });
  assert.deepEqual((await sent(row({ ends: true }))).calls.map((c) => c[0]), ['/staff/sync', '/staff/revoke']);
  assert.deepEqual((await sent(row({ sid: 's1', person: null }))).calls, [['/staff/revoke', { sid: 's1' }]]);
});
test('a call that is not confirmed is the error of the row, so the row is sent again', async () => {
  const gone = row({ person: { ...person, status: 'ended' } });
  assert.equal((await sent(gone, '/staff/sync')).error, '/staff/sync: timeout');
  assert.equal((await sent(gone, '/staff/revoke')).error, '/staff/revoke: timeout');
});
