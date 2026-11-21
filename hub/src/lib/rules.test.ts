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
  assert.ok(!all.some((f) => /export.*csv|text\/csv/i.test(f.s)), 'no export');
});

test('no message body reaches the database from the phone webhook (length and STOP/START only)', () => {
  const r = all.find((f) => f.p === 'app/api/webhooks/quo/route.ts')!;
  assert.match(r.s, /text_length: e\.body\.length/);
  assert.doesNotMatch(r.s, /body: e\.body/);
});

test('the shared line never guesses a business: no brand on calls in the hub code', () => {
  assert.ok(!all.some((f) => /comms_set_brand|menu_digit|brand_source/.test(f.s)));
});

test('every server module that reads cookies or sessions is marked server-only', () => {
  const bad = all.filter((f) => f.p.startsWith('lib/server/') && /next\/headers/.test(f.s) && !/^import 'server-only'/m.test(f.s)).map((f) => f.p);
  assert.deepEqual(bad, []);
});
