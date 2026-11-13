import { test } from 'node:test';
import assert from 'node:assert/strict';
import { e164, FakeSms, smsSegments, smsSend } from './sms.ts';

test('phone numbers become E.164 or nothing', () => {
  assert.equal(e164('(416) 555-0142'), '+14165550142'); assert.equal(e164('1-416-555-0142'), '+14165550142'); assert.equal(e164('+44 20 7946 0958'), '+442079460958');
  assert.equal(e164('555-0142'), null); assert.equal(e164(''), null);
});
test('segments: 160 plain, 70 with other characters', () => { assert.equal(smsSegments('a'.repeat(160)), 1); assert.equal(smsSegments('a'.repeat(161)), 2); assert.equal(smsSegments('é'.repeat(71)), 2); });
test('the SMS call is form encoded with basic auth; errors are classified', async () => {
  let req: { url: string; init: RequestInit } | null = null;
  const f = (async (url: string, init: RequestInit) => { req = { url, init }; return new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 }); }) as unknown as typeof fetch;
  assert.deepEqual(await smsSend({ accountSid: 'AC1', authToken: 't', from: '+14165550100' }, '416 555 0142', 'Hello', f), { id: 'SM1' });
  assert.match(req!.url, /Accounts\/AC1\/Messages\.json$/); assert.match(String(req!.init.body), /To=%2B14165550142/);
  assert.equal(((await smsSend({ accountSid: 'AC1', authToken: 't', from: 'x' }, 'nope', 'x', f)) as { kind: string }).kind, 'bad_number');
  const slow = (async () => new Response('{}', { status: 429 })) as unknown as typeof fetch;
  assert.equal(((await smsSend({ accountSid: 'AC1', authToken: 't', from: 'x' }, '4165550142', 'x', slow)) as { kind: string }).kind, 'throttle');
  const fake = new FakeSms(); await fake.send('4165550142', 'hi'); assert.deepEqual(fake.sent, [{ to: '+14165550142', body: 'hi' }]);
});
