import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWebhook } from './webhook-check.ts';

const url = 'https://hub.example.test/api/webhooks/quo';
const run = async (hooks: Array<{ url: string; status: string }> | Error, connect: { ok: true } | { ok: false; message: string } = { ok: true }) => {
  let n = 0;
  const r = await checkWebhook({ url, list: async () => { if (hooks instanceof Error) throw hooks; return hooks; }, connect: async () => { n += 1; return connect; } });
  return { r, n };
};
test('on: nothing is touched', async () => assert.deepEqual(await run([{ url, status: 'enabled' }]), { r: { state: 'on' }, n: 0 }));
test('switched off, or gone: put on again once', async () => {
  assert.deepEqual(await run([{ url, status: 'disabled' }]), { r: { state: 'fixed' }, n: 1 });
  assert.deepEqual(await run([{ url: 'https://other.example.test/x', status: 'enabled' }]), { r: { state: 'fixed' }, n: 1 });
});
test('it cannot be put on: off, with the reason', async () => assert.deepEqual(await run([], { ok: false, message: 'Key refused.' }), { r: { state: 'off', note: 'Key refused.' }, n: 1 }));
test('Quo does not answer: nothing is known, nothing changes', async () => assert.deepEqual(await run(new Error('timeout')), { r: null, n: 0 }));
