import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// Repository rules (3.4, 6.7, 10.6) checked over the source, so breaking one fails the check run.
const SRC = new URL('..', import.meta.url).pathname;
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
}
const all = files(SRC).filter((p) => !p.endsWith('.test.ts')).map((p) => ({ p: relative(SRC, p), s: readFileSync(p, 'utf8') }));

test('the database driver is imported in one module only (src/lib/db/repo.ts)', () => {
  const users = all.filter((f) => /from 'postgres'|require\('postgres'\)/.test(f.s)).map((f) => f.p);
  assert.deepEqual(users, ['lib/db/repo.ts']);
});

test('no browser module imports server code', () => {
  const bad = all.filter((f) => /^'use client'/.test(f.s) && /from '@\/lib\/(server|db)\/|from '\.\.\/lib\/(server|db)\//.test(f.s)).map((f) => f.p);
  assert.deepEqual(bad, []);
});

test('CASL rule 3: directory reads only through the capped functions, and no route handler returns person keys', () => {
  const dirFns = /'(people_search|person_get|suggestions_open)'/;
  const users = all.filter((f) => dirFns.test(f.s) && !f.p.endsWith('.test.ts')).map((f) => f.p).sort();
  assert.deepEqual(users, ['app/(portal)/(skeleton)/people/page.tsx']);
  const routes = all.filter((f) => f.p.endsWith('route.ts') && /person_key|people_search|person_get|customers\/changes/.test(f.s)).map((f) => f.p);
  assert.deepEqual(routes, []);
  // no export of people. The one download is the owner's earnings (0035): totals per day, never read with a person's data
  assert.deepEqual(all.filter((f) => /export.*csv|text\/csv/i.test(f.s) && f.p !== 'lib/ui/earnings.ts').map((f) => f.p), ['app/api/earnings/route.ts']);
  assert.doesNotMatch(all.find((f) => f.p === 'app/api/earnings/route.ts')!.s, /person|people|customer|portal_search|liveList|callBusiness/i);
});

test('the phone webhook checks the signature on the raw body before it reads anything (0018)', () => {
  const r = all.find((f) => f.p === 'app/api/webhooks/quo/route.ts')!;
  assert.match(r.s, /const raw = await req\.text\(\);[\s\S]*handleQuoWebhook\(raw,/);
  assert.doesNotMatch(r.s, /JSON\.parse|parseQuo/);
  const q = all.find((f) => f.p === 'lib/server/quo.ts')!.s;
  const at = (x: string) => q.indexOf(x);
  assert.ok(at('verifyQuo({ rawBody: raw') > 0 && at('verifyQuo({ rawBody: raw') < at('parseQuo(raw'), 'verify comes first');
  assert.match(q, /if \(!v\.ok\) return \{ status: 401/);
});

test('the WhatsApp webhook is refused without its key and checks the signature on the raw body before it reads anything (0067)', () => {
  const r = all.find((f) => f.p === 'app/api/webhooks/whatsapp/route.ts')!.s;
  const at = (x: string) => r.indexOf(x);
  assert.ok(at('if (!key)') > 0 && at('if (!key)') < at('verifyWhatsapp(raw'), 'no key comes first');
  assert.match(r, /const raw = await req\.text\(\);/);
  assert.match(r, /if \(!\(await verifyWhatsapp\(raw,[^\n]*status: 401/);
  assert.ok(at('verifyWhatsapp(raw') < at('JSON.parse('), 'verify comes before parse');
  // the report of a delivery is stored before the 200, not after it
  assert.match(r, /const s = await waStatus\(/); assert.ok(at('await waStatus(') < at('{ ok: true }'));
  // one door for every message of the line: nothing else sends a text on its own
  assert.deepEqual(all.filter((f) => /\bquoSendText\(/.test(f.s) && !f.p.endsWith('.test.ts')).map((f) => f.p).sort(), ['lib/server/milestones.ts', 'lib/server/quo-send.ts', 'lib/server/send-text.ts'], 'the milestone text to the owner is not part of a conversation');
});

test('the shared line never guesses a business: no brand on calls in the hub code', () => {
  assert.ok(!all.some((f) => /comms_set_brand|menu_digit|brand_source/.test(f.s)));
});

test('every server module that reads cookies or sessions is marked server-only', () => {
  const bad = all.filter((f) => f.p.startsWith('lib/server/') && /next\/headers/.test(f.s) && !/^import 'server-only'/m.test(f.s)).map((f) => f.p);
  assert.deepEqual(bad, []);
});
