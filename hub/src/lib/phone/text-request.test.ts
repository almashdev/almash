import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textRequest } from './text-request.ts';

test('a text ask: a person\'s text is signed, a business\'s own notice goes as written, marketing always carries STOP', () => {
  const ask = (b: Record<string, unknown>, key: string | null = null, brand: string | null = 'Ajar') => { const r = textRequest(b, key, brand); return r.ok ? r.ask : r.code; };
  assert.equal((ask({ to: '+15550100111', body: 'On my way', signed_by: 'Maya', about: { kind: 'job', id: 'j1' } }, 'key-00000001') as { body: string }).body, 'On my way\n- Maya, Ajar');
  // the shapes the brands send: the key in the body, no signer, no open item
  assert.deepEqual(ask({ to: '+15550100111', body: 'Ajar: your rental starts today.', kind: 'transactional', idempotency_key: 'ajar:0001' }),
    { to: '+15550100111', from: null, kind: 'transactional', signed_by: 'Ajar', text_length: 31, body: 'Ajar: your rental starts today.', about: { kind: 'notice', id: 'ajar:0001' } });
  assert.equal((ask({ body: 'Your crew is close.\n- Noor', from_number_id: 'shared', idempotency_key: 'zil-0000001' }) as { body: string }).body, 'Your crew is close.\n- Noor\n- Ajar');
  const promo = ask({ body: 'New this week.\n- Noor\nReply STOP to stop marketing texts.', idempotency_key: 'zil-0000002' }) as { kind: string; body: string };
  assert.equal(promo.kind, 'marketing'); assert.equal(promo.body.match(/STOP/g)!.length, 1);
  assert.deepEqual([ask({ body: 'x' }), ask({ body: ' ' }, 'key-00000001'), ask({ body: 'x', signed_by: '9' }, 'key-00000001'), ask({ body: 'x' }, 'key-00000001', null)], ['idempotency_key_required', 'bad_text', 'bad_signer', 'not_shared_line']);
});
