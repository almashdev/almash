import test from 'node:test';
import assert from 'node:assert/strict';
import { postSteps, type StepDue } from './call-steps.ts';
import type { BizResult } from './bizclient.ts';

const due: StepDue = { id: 'e1', claim: 'c1', business: 'shop', phone: '+15550100001', ended_at: '2027-01-02T15:00:00Z', summary: 'They want Friday.', steps: ['Send the price.'] };
const ok = (data: unknown): BizResult => ({ ok: true, status: 200, data, next_cursor: null, as_of: null });
const no = (status: number, code: string): BizResult => ({ ok: false, status, code, message: 'x' });

test('the business gets the steps and a summary, nothing else of the call', async () => {
  const sent: unknown[] = [];
  const a = await postSteps(async (...x) => { sent.push(...x); return ok({ taken: true, item: 'AG-1' }); }, { ...due, transcript: ['secret'] } as StepDue);
  assert.deepEqual(sent, ['shop', '/calls/steps', { event_id: 'e1', phone: '+15550100001', ended_at: '2027-01-02T15:00:00Z', summary: 'They want Friday.', steps: ['Send the price.'] }, 'e1']);
  assert.deepEqual(a, { id: 'e1', claim: 'c1', taken: true, why: null });
});
test('a business without the route is not ready yet, and a fault is a fault', async () => {
  const say = async (r: BizResult) => postSteps(async () => r, due);
  for (const r of [no(404, 'not_found'), no(404, 'not_supported'), no(0, 'no_key')]) assert.equal((await say(r)).error, 'not_deployed');
  assert.equal((await say(no(0, 'timeout'))).error, 'timeout');
  assert.equal((await say(no(503, 'unavailable'))).error, 'unavailable');
  assert.deepEqual(await say(ok({ taken: false, why: 'later' })), { id: 'e1', claim: 'c1', taken: false, why: 'later' });
  assert.deepEqual(await say(ok('nonsense')), { id: 'e1', claim: 'c1', taken: false, why: null });
});
