import assert from 'node:assert/strict';
import { test } from 'node:test';
import { asideRows, passMailOn } from './aside.ts';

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

test('the words of a sign-in code or a bank email never leave the server', () => {
  const row = { id: '1', from: 'a@example.test', name: null, to: 'desk@example.test', subject: 'S', body: 'Secret', at: '2027-01-01T10:00:00Z', proven: false, known: false, status: 'set aside', number: null, url: null };
  assert.deepEqual(asideRows(['code', 'bank', 'pitch'].map((why) => ({ ...row, why }))).map((r) => r.body), ['', '', 'Secret']);
});

test('an older email is passed on without the emails quoted in it, a newer one in one call', async () => {
  const asked: unknown[] = [];
  const old = async (p: { id: string; words?: string }) => { asked.push(p); return p.words ? { ok: true, lead: 'l1' } : { ok: false, cut: 'I need a price\n\nOn Mon, Jan 4, 2027 at 9:00, Desk wrote:\n> our old offer' }; };
  assert.equal(await passMailOn(old, '1'), 'l1');
  assert.deepEqual(asked, [{ id: '1' }, { id: '1', words: 'I need a price' }]);
  let calls = 0;
  assert.equal(await passMailOn(async () => { calls++; return { ok: true, lead: 'l2' }; }, '2'), 'l2');
  assert.equal(calls, 1);
});
