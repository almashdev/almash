import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendOne, type Told } from './push.ts';

const person = { business: 'ajar', staff_id: '11111111-1111-4111-8111-111111111111', email: 'robin@example.test', name: 'Robin Sample', role: 'sales', functions: [], mv: 4, status: 'active' as const };
const row = (o: Partial<Told> = {}): Told => ({ business: 'ajar', staff_id: person.staff_id, sid: null, before: null, mark: 'm', person, ...o });
const sent = async (t: Told, refuse?: string) => {
  const calls: Array<[string, unknown]> = [];
  const error = await sendOne(t, async (path, body) => { calls.push([path, body]); return path === refuse ? { ok: false, code: 'timeout' } : { ok: true }; });
  return { calls, error };
};

test('an active person is one flat sync; one who left also has every session ended, by person', async () => {
  const { business: _, ...body } = person;
  assert.deepEqual(await sent(row()), { calls: [['/staff/sync', body]], error: null });
  assert.deepEqual(await sent(row({ person: { ...person, status: 'ended' } })), { calls: [['/staff/sync', { ...body, status: 'ended' }], ['/staff/revoke', { staff_id: person.staff_id }]], error: null });
  const before = '2027-01-02T10:00:00.123456+00:00', end = ['/staff/revoke', { staff_id: person.staff_id, before }];
  assert.deepEqual((await sent(row({ before }))).calls, [end, ['/staff/sync', body]], 'a new authenticator carries the time of the change');
  assert.deepEqual((await sent(row({ before, person: null }))).calls, [end], 'the owner, where they are not on the list');
  assert.deepEqual((await sent(row({ sid: 's1', person: null }))).calls, [['/staff/revoke', { sid: 's1' }]]);
});
test('both calls are sent whatever the first answers, and one that is not confirmed keeps the row', async () => {
  const gone = row({ person: { ...person, status: 'ended' } });
  const missed = await sent(gone, '/staff/sync');
  assert.equal(missed.error, '/staff/sync: timeout');
  assert.deepEqual(missed.calls.map((c) => c[0]), ['/staff/sync', '/staff/revoke']);
  assert.equal((await sent(gone, '/staff/revoke')).error, '/staff/revoke: timeout');
});
