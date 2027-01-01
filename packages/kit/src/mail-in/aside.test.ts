import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asideRows } from './aside.ts';

test('each email says why it was set aside, and only one with somebody to answer has the button (REQ-150)', () => {
  const row = { id: '1', from: 'ann@example.test', name: 'Ann', to: 'desk@example.test', subject: '', body: 'Words', at: '2027-01-01T10:00:00Z', proven: false, known: false, status: 'set aside', number: null, url: null };
  const of = (why: string | null, status = 'set aside') => { const [r] = asideRows([{ ...row, why, status }]); return [r!.reason, r!.button]; };
  assert.deepEqual(asideRows([{ ...row, why: 'pitch' }]), [{ id: '1', reason: 'Somebody who sells to us', from: 'Ann, ann@example.test', subject: 'No subject', at: row.at, body: 'Words', button: 'This is a customer' }]);
  assert.deepEqual(of('too many'), ['More than 20 emails in one day from this address', 'This is a customer']);
  assert.deepEqual(of(null), ['Put aside by a person', 'This is a customer']);
  assert.deepEqual(of(null, 'system'), ['Sent by a machine', 'This is a customer']);
  assert.deepEqual(of('code'), ['A sign-in code', null]);
  assert.deepEqual(of('bank'), ['From the bank', null]);
});
