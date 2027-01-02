import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWhatsapp, sendWhatsapp, verifyWhatsapp } from './whatsapp.ts';
import { sendStaffMessage, staffAnswerRoute, staffMessageFates } from './hub-staff.ts';
import { composeText } from './messages.ts';
import { plainSigns, smsSegments } from './sms.ts';
import { runReach } from '../reach/server.ts';
import { reachForm, reachWords } from '../reach/model.ts';

const US = '+15550100000', HIM = '+15550100111';
const sig = async (raw: string, ts: string, k: CryptoKey) => Buffer.from(await crypto.subtle.sign({ name: 'Ed25519' }, k, Buffer.from(`${ts}|${raw}`))).toString('base64');

test('the WhatsApp signature is checked on the raw body and fails closed', async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const pub = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64'), now = 1_800_000_000, s = await sig('{}', String(now), pair.privateKey);
  const v = (raw: string, sg: string | null, ts: string | null, key: string | null, at = now) => verifyWhatsapp(raw, sg, ts, key, at);
  assert.deepEqual(await Promise.all([v('{}', s, String(now), pub), v('{ }', s, String(now), pub), v('{}', s, String(now), pub, now + 301), v('{}', s, String(now + 1), pub), v('{}', null, String(now), pub), v('{}', s, null, pub), v('{}', s, String(now), ''), v('{}', s, String(now), 'AAAA')]),
    [true, false, false, false, false, false, false, false]);
});

test('a delivery is a message, an answer typed on the phone or a report; groups and reactions never', () => {
  const got = (body: object, more: object = {}) => readWhatsapp({ data: { event_type: 'message.received', payload: { id: 'p', type: 'WHATSAPP', from: { phone_number: HIM }, to: [{ phone_number: US }], body, ...more } } });
  const q = got({ foreign_id: 'm1', timestamp: '1798800000', type: 'text', text: { body: 'Are you open?' } });
  assert.deepEqual([q?.ours, q?.message?.ext_id, q?.message?.direction, q?.message?.number, q?.message?.text, q?.message?.at], [US, 'wa:m1', 'in', HIM, 'Are you open?', '2027-01-01T10:40:00.000Z']);
  assert.equal(got({ foreign_id: 'm2', type: 'image', image: { id: 'f', caption: 'the door' } })?.message?.text, '(picture) the door');
  assert.equal(got({ foreign_id: 'm3', type: 'reaction', reaction: { emoji: 'ok' } }), null);
  assert.equal(got({ foreign_id: 'm4', group_id: 'g', type: 'text', text: { body: 'in a group' } }), null);
  assert.equal(got({ foreign_id: 'm5', type: 'text', text: { body: 'number hidden' } }, { from: {} })?.message?.number, null);
  const echo = readWhatsapp({ data: { event_type: 'message.echo', payload: { id: 'p', type: 'WHATSAPP', from: { phone_number: US }, to: HIM, body: { foreign_id: 'e1', type: 'text', text: { body: 'Yes' } } } } });
  assert.deepEqual([echo?.ours, echo?.message?.direction, echo?.message?.number], [US, 'out', HIM]);
  const fate = (event_type: string, status: string) => readWhatsapp({ data: { event_type, payload: { id: 'o1', type: 'WHATSAPP', from: { phone_number: US }, to: [{ phone_number: HIM, status }], errors: [] } } })?.status?.status;
  assert.deepEqual([fate('message.finalized', 'delivered'), fate('message.finalized', 'delivery_failed'), fate('message.read', 'delivered'), fate('message.sent', 'sent')], ['delivered', 'failed', 'read', undefined]);
  assert.equal(readWhatsapp({ data: { event_type: 'message.received', payload: { type: 'SMS' } } }), null);
});

test('a template carries its words as variables; with no key nothing is sent', async () => {
  const sent: string[] = [];
  const fake = (async (_u: string, init: RequestInit) => { sent.push(String(init.body)); return Response.json({ data: { id: 'x1' } }); }) as unknown as typeof fetch;
  assert.deepEqual(await sendWhatsapp({ key: 'k', from: US, to: HIM, text: 'Hi', template: 'staff_alert', params: ['Hi'] }, fake), { ok: true, id: 'x1' });
  const b = JSON.parse(sent[0]!) as { whatsapp_message: { type: string; text?: unknown; template: { name: string; components: Array<{ parameters: Array<{ text: string }> }> } } };
  assert.deepEqual([b.whatsapp_message.type, b.whatsapp_message.text, b.whatsapp_message.template.name, b.whatsapp_message.template.components[0]!.parameters[0]!.text], ['template', undefined, 'staff_alert', 'Hi']);
  assert.equal((await sendWhatsapp({ key: '', from: US, to: HIM, text: 'x' }, fake)).ok, false);
  assert.equal(sent.length, 1);
});

test('only a clear no means that it did not go; the reports of one message go to their own address', async () => {
  const got: string[] = [], answer = (r: () => Response) => (async (_u: string, i: RequestInit) => { got.push(String(i.body)); return r(); }) as unknown as typeof fetch;
  const refused = async (r: () => Response) => { const s = await sendWhatsapp({ key: 'k', from: US, to: HIM, text: 'x', reports: 'https://hub.example.test/w?m=1' }, answer(r)); return s.ok ? 'ok' : s.refused; };
  const st = (status: number) => () => Response.json({ errors: [{ title: 'x' }] }, { status });
  assert.deepEqual([await refused(st(400)), await refused(st(422)), await refused(st(429)), await refused(st(408)), await refused(st(500)), await refused(st(503)), await refused(() => { throw new Error('timeout'); })], [true, true, true, false, false, false, false]);
  assert.equal((JSON.parse(got[0]!) as { webhook_url: string }).webhook_url, 'https://hub.example.test/w?m=1');
});

test('one curly sign costs as much as a second text, so it becomes plain', () => {
  const c = (n: number) => String.fromCharCode(n), odd = `It${c(8217)}s ${c(8220)}late${c(8221)} ${c(8212)} call${c(8230)}${c(8203)}`;
  assert.equal(plainSigns(odd), 'It\'s "late" - call...');
  assert.equal(composeText(odd, 'Maya', 'transactional', 'Ajar'), 'It\'s "late" - call...\n- Maya, Ajar');
  const long = `${'a'.repeat(150)}${c(8217)}`;
  assert.deepEqual([smsSegments(long), smsSegments(plainSigns(long))], [3, 1]);
});

const hub = { base: 'https://hub.example.test', keyId: 'kit-test-1', secret: 's'.repeat(32) };
const answers = (...r: Array<[number, unknown]>) => { const seen: Array<{ key: string | null; body: Record<string, unknown> }> = []; const f = (async (_u: string, i: RequestInit) => { seen.push({ key: new Headers(i.headers).get('idempotency-key'), body: JSON.parse(String(i.body)) }); const [status, body] = r[Math.min(seen.length, r.length) - 1]!; return Response.json(body, { status }); }) as unknown as typeof fetch; return { f, seen }; };

test('a staff message names the person and never a number; a refusal is final, silence is not', async () => {
  const m = { id: 'a1', staff_id: 's1', body: 'Late', urgent: true };
  const ok = answers([200, { data: { channel: 'whatsapp' } }]);
  assert.deepEqual(await sendStaffMessage(hub, m, ok.f), { ok: true, channel: 'whatsapp' });
  assert.deepEqual([ok.seen[0]!.key, Object.keys(ok.seen[0]!.body)], ['reach-a1', ['staff_id', 'body', 'urgent', 'ask']]);
  assert.deepEqual(await sendStaffMessage(hub, m, answers([409, { error: { message: 'No phone number on file.' } }]).f), { ok: false, error: 'No phone number on file.', final: true });
  assert.equal(((await sendStaffMessage(hub, m, answers([503, {}]).f)) as { final: boolean }).final, false);
  assert.equal(((await sendStaffMessage(hub, m, (async () => { throw new Error('down'); }) as unknown as typeof fetch)) as { final: boolean }).final, false);
});

test('the minute job reports every message and calls off what was opened since', async () => {
  const calls: Array<[string, unknown]> = [], h = answers([200, { data: { channel: 'whatsapp' } }], [503, {}], [200, { data: {} }]);
  const rpc = async <T,>(name: string, args?: Record<string, unknown>): Promise<T> => { calls.push([name, args?.p]); return (name === 'reach_due' ? [{ id: '1', staff_id: 's', body: 'x', urgent: false }, { id: '2', staff_id: 's', body: 'y', urgent: false }] : name === 'reach_called_off' ? ['9'] : null) as T; };
  const warn = console.warn; console.warn = () => undefined;
  try {
    assert.deepEqual(await runReach(rpc, hub, h.f), { sent: 1, failed: 1 });
    assert.deepEqual(calls.filter((c) => c[0] === 'reach_done').map((c) => (c[1] as { ok: boolean }).ok), [true, false]);
    assert.deepEqual(h.seen[2]!.body, { called_off: ['reach-9'] });
    // what the hub took before: its end comes back, and a hub that says nothing is no answer
    const f = answers([200, { data: { results: [{ key: 'reach-7', state: 'failed', channel: 'text', error: 'No.' }] } }]), told: unknown[] = [];
    const later = async <T,>(name: string, args?: Record<string, unknown>): Promise<T> => { if (name === 'reach_settle') told.push(args!.p); return (name === 'reach_waiting' ? ['7'] : name === 'reach_due' ? [] : null) as T; };
    await runReach(later, hub, f.f); await runReach(later, hub, answers([503, {}]).f);
    assert.deepEqual(f.seen[0]!.body, { results: ['reach-7'] });
    assert.deepEqual(told, [[{ id: '7', state: 'failed', channel: 'text', error: 'No.' }], []]);
    assert.equal(await staffMessageFates(hub, ['7'], answers([503, {}]).f), null);
    calls.length = 0; await runReach(rpc, null);
    assert.deepEqual(calls.filter((c) => c[0] === 'reach_done').map((c) => (c[1] as { final: boolean }).final), [true, true], 'no hub: not tried for ever');
  } finally { console.warn = warn; }
});

test('an answer from WhatsApp is one choice or their own words, never both and never neither', async () => {
  const got: unknown[] = [], id = '00000000-0000-4000-8000-000000000001';
  const run = (body: unknown) => staffAnswerRoute(async (a) => { got.push(a); return 'Maya has your answer.'; }).handle({ body } as never);
  assert.deepEqual(await run({ question_id: id, staff_id: id, option: 1, words: null }), { data: { reply: 'Maya has your answer.' } });
  assert.deepEqual(got, [{ question_id: id, staff_id: id, option: 1, words: null }]);
  for (const bad of [{ question_id: id, staff_id: id }, { question_id: id, staff_id: id, option: 1, words: 'x' }, { question_id: id, staff_id: id, option: 9 }, { question_id: 'x', staff_id: id, option: 1 }, null]) await assert.rejects(run(bad));
  assert.equal(got.length, 1);
});

test('the card says what happens now, and its form sends only what was chosen', () => {
  assert.match(reachWords({ is_on: false, after_app: 'phone', kinds: [] }), /^Off\./);
  assert.match(reachWords({ is_on: true, after_app: 'phone', kinds: [] }), /no alert is chosen/);
  assert.doesNotMatch(reachWords({ is_on: true, after_app: 'email', kinds: [{ code: 'a1', wait: 'normal', line: '' }] }), /WhatsApp|text/);
  const fd = new FormData(); for (const [k, v] of [['is_on', 'on'], ['kind:late', 'urgent'], ['kind:other', ''], ['per_day', '8'], ['urgent_min', '5 ']]) fd.set(k!, v!);
  assert.deepEqual(reachForm(fd), { is_on: true, kinds: [{ code: 'late', wait: 'urgent' }], per_day: 8 });
});
