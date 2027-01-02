import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textRequest } from './text-request.ts';

test('a text ask: a person\'s text is signed, a business\'s own notice goes as written, marketing always carries STOP', () => {
  const ask = (b: Record<string, unknown>, key: string | null = null, brand: string | null = 'Ajar') => { const r = textRequest(b, key, brand); return r.ok ? r.ask : r.code; };
  assert.equal((ask({ to: '+15550100111', body: 'On my way', signed_by: 'Maya', about: { kind: 'job', id: 'j1' } }, 'key-00000001') as { body: string }).body, 'On my way\n- Maya, Ajar');
  // the shapes the brands send: the key in the body, no signer, no open item
  assert.deepEqual(ask({ to: '+15550100111', body: 'Ajar: your rental starts today.', kind: 'transactional', idempotency_key: 'ajar:0001' }),
    { to: '+15550100111', from: null, kind: 'transactional', signed_by: 'Ajar', text_length: 31, body: 'Ajar: your rental starts today.', about: { kind: 'notice', id: 'ajar:0001' }, auto: true, asked: false, can_wait: false, written_at: null });
  assert.equal((ask({ body: 'Your crew is close.\n- Noor', from_number_id: 'shared', idempotency_key: 'zil-0000001' }) as { body: string }).body, 'Your crew is close.\n- Noor\n- Ajar');
  const promo = ask({ body: 'New this week.\n- Noor\nReply STOP to stop marketing texts.', idempotency_key: 'zil-0000002' }) as { kind: string; body: string };
  assert.equal(promo.kind, 'marketing'); assert.equal(promo.body.match(/STOP/g)!.length, 1);
  assert.deepEqual([ask({ body: 'x' }), ask({ body: ' ' }, 'key-00000001'), ask({ body: 'x', signed_by: '9' }, 'key-00000001'), ask({ body: 'x' }, 'key-00000001', null)], ['idempotency_key_required', 'bad_text', 'bad_signer', 'not_shared_line']);
});

test('0044: who wrote a text and whether it can wait for the morning', () => {
  const flags = (b: Record<string, unknown>) => { const r = textRequest({ to: '+15550100111', idempotency_key: 'key-00000001', ...b }, null, 'Boook'); if (!r.ok) throw new Error(r.code); return [r.ask.auto ?? false, r.ask.asked ?? null, r.ask.can_wait ?? null]; };
  assert.deepEqual(flags({ body: 'Your statement is ready.' }), [true, false, true]);
  assert.deepEqual(flags({ body: 'Your crew is on the way.' }), [true, false, false]);
  assert.deepEqual(flags({ body: 'Your statement is ready.', urgent: true }), [true, false, false]);
  assert.deepEqual(flags({ body: 'See you today.', urgent: false }), [true, false, true]);
  assert.deepEqual(flags({ body: 'Your sign-in code is 482913. It works for 10 minutes.' }), [true, true, false]);
  // a person wrote it: none of the notice rules hold
  for (const who of [{ signed_by: 'Maya' }, { staff_id: 's-1' }, { kind: 'reply' }, { written_by: 'person' }]) assert.deepEqual(flags({ body: 'Your statement is ready.', ...who }), [false, null, null]);
  const old = textRequest({ body: 'x', idempotency_key: 'key-00000001', written_at: '2026-12-01T10:00:00Z' }, null, 'Boook');
  assert.equal(old.ok && old.ask.written_at, '2026-12-01T10:00:00.000Z');
});

test('REQ-150: a notice nobody typed has at most 300 letters in whole sentences, a person\'s text stays as written', () => {
  const long = `Your crew comes on Monday. ${Array.from({ length: 9 }, (_, i) => `Line ${i + 1} tells one more thing about the visit.`).join(' ')} See https://example.test/visit`;
  const r = textRequest({ to: '+15550100111', body: long, kind: 'marketing', idempotency_key: 'key-00000001' }, null, 'Boook');
  assert.ok(r.ok && r.ask.body.length <= 300 && /visit\. .*https:\/\/example\.test\/visit\n- Boook\nReply STOP/.test(r.ask.body), r.ok ? r.ask.body : r.code);
  const one = textRequest({ to: '+15550100111', body: 'a'.repeat(400), idempotency_key: 'key-00000001' }, null, 'Boook');
  assert.equal(one.ok, false);
  for (const b of [{ body: long, written_by: 'person' }, { body: `${long}\n- Noor` }]) { const p = textRequest({ to: '+15550100111', idempotency_key: 'key-00000001', ...b }, null, 'Boook'); assert.ok(p.ok && p.ask.body.startsWith(long)); }
});

test('REQ-150: a notice signed by the business itself is no text of a person', () => {
  const long = `Your stay starts on Monday. ${Array.from({ length: 9 }, (_, i) => `Line ${i + 1} tells one more thing about the visit.`).join(' ')}`;
  const send = (sign: string, brand: string) => textRequest({ to: '+15550100111', body: `${long}\n- ${sign}`, idempotency_key: 'key-00000001' }, null, brand);
  for (const [sign, brand] of [['Boook', 'Boook'], ['The Boook team', 'Boook'], ['Your team', 'Boook'], ['Buy Back', 'BuyBack'], ['Clean', 'Clean Guys']] as const) { const r = send(sign, brand); assert.ok(r.ok && r.ask.body.length <= 300, sign); }
  for (const sign of ['Noor', 'Mary Ann']) { const r = send(sign, 'Boook'); assert.ok(r.ok && r.ask.body.startsWith(long), sign); }
});
