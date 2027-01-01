// REQ-150: the check that no CarmaCars feature is forgotten catches what it must.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BUSINESSES, checkList, checkProofs, sourceKeys, unsorted } from './check-carry-over.mjs';

const everywhere = (e) => Object.fromEntries(Object.keys(BUSINESSES).map((b) => [b, { ...e }]));
const feature = (over = {}) => ({ id: 'quote-email', title: 'A quote email', priority: 1, from: ['REQ-1', 'email:quote_ready'], in: everywhere({ open: 'Nothing sends it yet.' }), ...over });

test('the real list is whole', () => {
  assert.deepEqual(checkList(JSON.parse(readFileSync('docs/almash-port/carry-over.json', 'utf8'))).errors, []);
});

test('a business nobody answered for, a key twice and a claim without proof all fail', () => {
  const noAjar = feature(); delete noAjar.in.ajar;
  assert.match(checkList({ features: [noAjar], none: [] }).errors.join(), /says nothing about ajar/);
  assert.match(checkList({ features: [feature()], none: [{ why: 'cars only', from: ['REQ-1'] }] }).errors.join(), /REQ-1 is in "quote-email" and in "cars only"/);
  const bare = feature(); bare.in.boook = {};
  assert.match(checkList({ features: [bare], none: [] }).errors.join(), /quote-email, boook: needs a proof/);
  const half = feature(); half.in.boook = { file: 'a.ts' };
  assert.match(checkList({ features: [half], none: [] }).errors.join(), /go together/);
});

test('new work in CarmaCars is flagged until somebody sorts it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'source-'));
  for (const d of ['docs/owner', 'emails/src/emails', 'supabase/migrations', 'web/src/lib/platform']) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'docs/owner/requirements.json'), JSON.stringify([{ id: 'REQ-1', status: 'done' }, { id: 'REQ-2', status: 'done', title: 'Late alerts' }, { id: 'REQ-3', status: 'in progress' }]));
  writeFileSync(join(dir, 'emails/src/emails/a.mjs'), "export default [{ code: 'quote_ready' }, { code: 'quote_late' }];");
  writeFileSync(join(dir, 'supabase/migrations/1.sql'), "select cron.schedule('late-watch', '* * * * *', 'select 1');");
  writeFileSync(join(dir, 'web/src/lib/platform/cron-plan.ts'), "add(true, '/api/jobs/late');");
  const { keys } = checkList({ features: [feature()], none: [] });
  assert.deepEqual(unsorted(keys, await sourceKeys(dir)).map((e) => e.split(': new')[0]), ['REQ-2', 'email:quote_late', 'job:late-watch', 'job:web-late']);
});

test('a proof that moved is fine, one that is gone is not', () => {
  const root = mkdtempSync(join(tmpdir(), 'repos-'));
  const dir = join(root, 'ajar');
  mkdirSync(dir);
  writeFileSync(join(dir, 'moved.ts'), "send('quote_ready')");
  execFileSync('git', ['init', '-q', dir]); execFileSync('git', ['-C', dir, 'add', '.']);
  const list = (has) => ({ features: [{ id: 'x', title: 'A quote email', in: { ajar: { file: 'old.ts', has } } }] });
  assert.deepEqual(checkProofs(list("send('quote_ready')"), root), []);
  assert.match(checkProofs(list("send('quote_gone')"), root).join(), /no longer where the list says/);
});
