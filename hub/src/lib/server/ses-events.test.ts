import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleSes, mailEvents, type MailEvent } from './ses-events.ts';

// 0063 (REQ-141): a delivery and a return reach the database by message id; an unsigned, foreign or old notice does not.
const TOPIC = 'arn:aws:sns:ca-central-1:1:mail', NOW = Date.parse('2027-01-02T12:00:00Z');
const delivery = JSON.stringify({ eventType: 'Delivery', mail: { messageId: 'm1', destination: ['owner@example.test'] }, delivery: { timestamp: '2027-01-02T11:59:58.000Z', recipients: ['owner@example.test'] } });
const bounce = JSON.stringify({ eventType: 'Bounce', mail: { messageId: 'm2' }, bounce: { bounceType: 'Permanent', bounceSubType: 'General', bouncedRecipients: [{ emailAddress: 'gone@example.test' }, { emailAddress: 'two@example.test' }] } });
async function send(message: Record<string, unknown>, o: { ok?: boolean; topicArn?: string | undefined; get?: typeof fetch } = {}) {
  const saved: MailEvent[][] = [], asked: unknown[] = [];
  const r = await handleSes('{}', { topicArn: 'topicArn' in o ? o.topicArn : TOPIC, now: NOW, get: o.get, save: async (e) => { saved.push(e); },
    verify: (async (_raw: string, opts: unknown) => { asked.push(opts); return o.ok === false ? { ok: false, reason: 'x' } : { ok: true, message }; }) as never });
  return { status: r.status, saved, asked };
}
const note = (Message: string, Timestamp = '2027-01-02T11:59:59Z') => ({ Type: 'Notification', Timestamp, Message });

test('a delivery and a return are read, with no address', () => {
  assert.deepEqual(mailEvents(delivery), [{ kind: 'delivery', message_id: 'm1', at: '2027-01-02T11:59:58.000Z' }]);
  const b = mailEvents(bounce);
  assert.deepEqual(b.map((x) => [x.kind, x.message_id]), [['bounce', 'm2']]);
  assert.doesNotMatch(JSON.stringify([...b, ...mailEvents(delivery)]), /@/);
  for (const x of ['', 'null', '{}', '{"eventType":"Delivery"}', JSON.stringify({ eventType: 'Open', mail: { messageId: 'm' } })]) assert.deepEqual(mailEvents(x), [], x);
});
test('shut without a topic, and only a fresh signed notice of our topic is heard', async () => {
  assert.equal((await send(note(delivery), { topicArn: undefined })).status, 503);
  const no = await send(note(delivery), { ok: false });
  assert.deepEqual([no.status, no.saved, no.asked], [403, [], [{ topicArn: TOPIC }]]);
  assert.deepEqual((await send(note(delivery, '2027-01-02T10:00:00Z'))).status, 403);
  assert.deepEqual((await send({ Type: 'Notification', Message: delivery })).status, 403);
  const yes = await send(note(delivery));
  assert.deepEqual([yes.status, yes.saved.length], [200, 1]);
});
test('a subscription is confirmed at Amazon and nowhere else', async () => {
  const went: string[] = [], get = (async (u: string) => { went.push(u); return new Response('ok'); }) as typeof fetch;
  const ask = (SubscribeURL: string) => send({ Type: 'SubscriptionConfirmation', Timestamp: '2027-01-02T11:59:59Z', SubscribeURL }, { get });
  assert.equal((await ask('http://169.254.169.254/latest')).status, 403);
  assert.equal((await ask('https://sns.ca-central-1.amazonaws.com/?Action=ConfirmSubscription')).status, 200);
  assert.deepEqual(went, ['https://sns.ca-central-1.amazonaws.com/?Action=ConfirmSubscription']);
});
