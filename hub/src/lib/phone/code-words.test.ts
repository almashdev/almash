import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { textRequest } from './text-request.ts';

// REQ-161: a code text is stored with 000000 for its digits (app._code_hidden) and goes to the phone with the real ones.
test('the database hides every text the kit knows as a code', () => {
  const dir = new URL('../../../db/migrations/', import.meta.url);
  const sql = readdirSync(dir).sort().map((f) => readFileSync(new URL(f, dir), 'utf8')).filter((s) => /function app\._code_hidden\(/.test(s)).at(-1)!;
  const kit = readFileSync(new URL('../../../../packages/kit/src/comms/messages.ts', import.meta.url), 'utf8');
  const short = /const CODE_SHORT = \[([\s\S]*?)\n\];/.exec(kit)![1]!;
  const rules = [/const CODE_WORD = \/(.+)\/i;/.exec(kit)![1]!, ...[...short.matchAll(/^ {2}\/(.+)\/i,$/gm)].map((m) => m[1]!)];
  assert.equal(rules.length, 4);
  for (const r of rules) assert.ok(sql.includes(`'${r.replaceAll('\\b', '\\y')}'`), `app._code_hidden does not have: ${r}`);
});

test('the phone gets the real code, the first time and when the business asks again', () => {
  const ask = () => { const r = textRequest({ to: '+15550100111', body: 'Your sign-in code is 482913. It works for 10 minutes.', idempotency_key: 'key-00000001' }, null, 'BuyBack'); return r.ok ? r.ask.body : r.code; };
  assert.equal(ask(), 'Your sign-in code is 482913. It works for 10 minutes.\n- BuyBack');
  assert.equal(ask(), ask());
  // both senders give the phone the words they were asked to send, never the stored row
  const route = readFileSync(new URL('../../app/internal/v1/comms/text/route.ts', import.meta.url), 'utf8');
  assert.match(route, /sendOut\(\{ id: decision\.id, from: decision\.from!, to: decision\.to!, body: t\.ask\.body \}\)/);
  assert.match(readFileSync(new URL('../server/actions.ts', import.meta.url), 'utf8'), /sendOut\(\{ id: d\.id!?, from: d\.from!, to: d\.to!, body: content \}\)/);
  // and the one way out hands those words to the phone
  assert.match(readFileSync(new URL('../server/send-text.ts', import.meta.url), 'utf8'), /quoSendText\(m\.from, m\.to, m\.body\)/);
});
