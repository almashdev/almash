import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keepQuoKey, type KeySteps } from './quo-key.ts';

const run = async (state: Awaited<ReturnType<KeySteps['check']>>, connect: Awaited<ReturnType<KeySteps['connect']>> = { ok: true }) => {
  const did: string[] = [];
  const r = await keepQuoKey({ check: async () => { did.push('check'); return state; }, save: async () => { did.push('save'); }, connect: async () => { did.push('connect'); return connect; } });
  return { ...r, did: did.join() };
};
test('a key that holds the shared number is saved, then connected', async () =>
  assert.deepEqual(await run('held'), { ok: true, message: 'This key holds the shared number. It is saved and Quo is connected.', did: 'check,save,connect' }));
test('any other key is never saved, and the words say why', async () => {
  for (const [s, words] of [['other_account', /belongs to another Quo account.*not saved/], ['key_refused', /Quo refused this key.*not saved/], ['no_answer', /could not be reached.*not saved/], ['no_line', /Not saved/]] as const) {
    const r = await run(s);
    assert.equal(r.ok, false); assert.equal(r.did, 'check', s); assert.match(r.message, words);
  }
});
test('saved, but Quo does not connect yet: it says both', async () => {
  const r = await run('held', { ok: false, message: 'Quo 500.' });
  assert.equal(r.ok, true); assert.match(r.message, /is saved\. Quo is not connected yet: Quo 500\. The hub tries again/);
});
test('the action is for the owner, the field hides what is typed, and the key is sealed for this use only', () => {
  const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  assert.match(read('lib/server/actions.ts'), /'quo\.key': async \(s, raw\) => \{\n\s+if \(!s\.is_owner\)/);
  assert.match(read('lib/server/actions.ts'), /'quo\.key_remove': async \(s\) => \{\n\s+if \(!s\.is_owner\)/);
  assert.match(read('app/(portal)/(skeleton)/phone/page.tsx'), /action="quo\.key"[^>]*type: 'password'/);
  assert.match(read('lib/server/quo.ts'), /seal\(env\.keyEnc\(\), key, QUO_KEY_AAD\)/);
});
