import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerSubject, inboxInAddress, newestShown, updateTitle, waitFor, wayFirst, wayNow, type InboxLine } from './model.ts';
import { inboxAction, type InboxDeps } from './server.ts';
import type { StaffDb } from '../chat/server.ts';

const line = (o: Partial<InboxLine>): InboxLine => ({ conv: 'chat:1', at: '2026-03-02T15:00:00Z', channel: 'chat', sent: false, body: 'Hi', ...o });
const ways = [{ channel: 'chat' as const, id: '1', to: null }, { channel: 'email' as const, id: 'inbox:mail:x', to: 'zoe@example.test' }];
const brand = { name: 'ExampleCo', origin: 'https://example.test', accent: '#111111', footer: 'ExampleCo' };

test('the answer goes the way their newest message came', () => {
  assert.equal(wayFirst({ ways, lines: [line({}), line({ channel: 'email' }), line({ channel: 'chat', sent: true })] })?.channel, 'email');
  assert.equal(wayFirst({ ways, lines: [line({ channel: 'form' })] })?.channel, 'email');
  assert.equal(wayFirst({ ways, lines: [line({ channel: 'text' })] })?.channel, 'chat'); // no text line here: the first way there is
  assert.equal(wayFirst({ ways: [], lines: [line({})] }), null);
});
test('the address is the one that was there when they started to write, and it goes to the server to be checked', async () => {
  const meanwhile = [{ channel: 'email' as const, id: 'inbox:mail:y', to: 'other@example.test' }];
  assert.equal(wayNow(meanwhile, 'email', ways[1]!)?.to, 'zoe@example.test');
  assert.equal(wayNow(meanwhile, 'email', null)?.to, 'other@example.test');
  const { d, got } = deps();
  await inboxAction(d, { action: 'email', id: 'inbox:mail:x', to: 'zoe@example.test', subject: 'Re', body: 'Yes.' });
  assert.equal(got[0]![1].to, 'zoe@example.test');
});
test('no answer needed is about the newest message on the screen', async () => {
  const { d, got } = deps(), at = newestShown([line({}), line({ at: '2026-03-02T15:00:00.123456Z' })]);
  await inboxAction(d, { action: 'do', do: 'done', c: 'chat:1', at });
  assert.equal(got[0]![1].at, '2026-03-02T15:00:00.123456Z');
});
test('the subject is theirs with one Re, or what the business starts with', () => {
  assert.equal(answerSubject([line({ channel: 'email', subject: 'RE: Fwd: re: The date' }), line({})]), 'Re: The date');
  assert.equal(answerSubject([line({})], 'Your question'), 'Your question');
});
test('an address names a conversation, never an email address', () => {
  assert.equal(inboxInAddress('?c=mail%3Aabc'), 'mail:abc');
  assert.equal(inboxInAddress('?c=zoe%40example.test'), null);
  assert.equal(waitFor('2026-03-02T15:00:00Z', Date.parse('2026-03-02T15:12:00Z')), '12 min');
});

const deps = (o: Partial<InboxDeps> = {}) => {
  const got: Array<[string, Record<string, unknown>]> = [];
  const d: InboxDeps = { by: 's1', read: async (p) => { got.push(['read', p]); return { rows: [] }; }, act: async (p) => { got.push(['do', p]); return { ok: true }; },
    email: { brand, from: 'Ann Lee', send: async (p) => { got.push(['email', p]); } }, ...o };
  return { d, got };
};
test('only known fields reach the database', async () => {
  const { d, got } = deps();
  await inboxAction(d, { action: 'read', what: 'list', tab: 'all', q: '', staff: 's2', p_staff: 's2' });
  assert.deepEqual(got, [['read', { what: 'list', tab: 'all' }]]);
  assert.equal((await inboxAction(d, { action: 'drop' })).ok, false);
});
test('an email is made in the look of the business, and an empty one is not sent', async () => {
  const { d, got } = deps();
  assert.deepEqual(await inboxAction(d, { action: 'email', id: 'inbox:mail:x', subject: 'Re: The date', body: 'Yes.' }), { ok: true });
  assert.equal(got[0]![1].id, 'inbox:mail:x'); assert.match(String(got[0]![1].html), /ExampleCo/);
  assert.equal((await inboxAction(d, { action: 'email', id: 'x', subject: 'a', body: '' })).error, 'Write a message of 2 to 20,000 characters.');
  assert.equal(got.length, 1);
});
test('an answer in a chat goes by the inbox rules and reaches a visitor who left', async () => {
  const mails: unknown[] = [], chat = { thread: async () => ({ email: 'zoe@example.test', visitor_online: false }), act: async () => { throw new Error('not this door'); }, away: async (m: unknown) => { mails.push(m); } } as unknown as StaffDb;
  const { d, got } = deps({ chat });
  assert.equal((await inboxAction(d, { action: 'do', do: 'reply', c: 'chat:1', channel: 'chat', id: '1', body: 'Yes' })).ok, true);
  assert.equal(got[0]![0], 'do'); assert.equal(mails.length, 1);
  const no = deps({ chat, act: async () => { throw Object.assign(new Error('That conversation was not found.'), { code: 'P0001' }); } });
  assert.deepEqual(await inboxAction(no.d, { action: 'do', do: 'reply', c: 'chat:1', channel: 'chat', id: '1', body: 'Yes' }), { ok: false, error: 'That conversation was not found.' });
  assert.equal(mails.length, 1);
});
test('a fault of the database is not shown to staff', async () => {
  const { d } = deps({ read: async () => { throw Object.assign(new Error('relation app.x does not exist'), { code: '42P01' }); } });
  const was = console.error; console.error = () => undefined;
  try { assert.equal((await inboxAction(d, { action: 'read' })).error, 'That did not work. Try again.'); } finally { console.error = was; }
});

test('an update without a code still has a title', () => { assert.equal(updateTitle(''), 'Update'); assert.equal(updateTitle(undefined), 'Update'); });
