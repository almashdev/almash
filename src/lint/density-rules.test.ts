import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bin = (f: string) => fileURLToPath(new URL(`../../bin/${f}`, import.meta.url));

test('almash-density-rules: a long line, a wall of text or a stack of cards fails; a reason, the baseline and public pages pass', () => {
  const app = mkdtempSync(join(tmpdir(), 'density-'));
  for (const d of ['src/app/staff/a', 'src/app/about', 'scripts']) mkdirSync(join(app, d), { recursive: true });
  const put = (s: string, f = 'src/app/staff/a/page.tsx') => writeFileSync(join(app, f), s);
  const run = (...a: string[]) => spawnSync('node', [bin('density-rules.mjs'), ...a], { cwd: app, encoding: 'utf8' });
  const long = 'word '.repeat(45);
  put(`export default () => <p>${long}</p>;`, 'src/app/about/page.tsx');
  put('export default () => <Head title="A" sub="Short." />;'); assert.equal(run().status, 0, run().stderr);
  for (const [s, rule] of [[`<Head title="A" sub="${'x'.repeat(91)}" />`, 'purpose'], [`<p>${long}</p>`, 'para'], [`<Empty>${'x'.repeat(81)}</Empty>`, 'empty'], [`<div>${'<Card>x</Card>'.repeat(9)}</div>`, 'long']]) {
    put(`export default () => ${s};`);
    const r = run(); assert.equal(r.status, 1, rule); assert.match(r.stderr, new RegExp(`staff/a/page\\.tsx:1  ${rule}`));
  }
  // called by its short name, as npm does it: through a link
  const link = join(app, 'almash-density-rules'); symlinkSync(bin('density-rules.mjs'), link);
  assert.equal(spawnSync('node', [link], { cwd: app, encoding: 'utf8' }).status, 1, 'the short name checks too');
  put(`// density-allow: legal words\nexport default () => <p>${long}</p>;`); assert.equal(run().status, 0);
  put(`export default () => <p>${long}</p>;`); assert.equal(run('--update', '--init').status, 0); assert.equal(run().status, 0, 'known breaches pass');
  put(`export default () => <><p>${long}</p><p>${long}more</p></>;`); assert.equal(run().status, 1, 'a new one fails');
});

test('almash-check-migrations: a new migration keeps its locks last; one that is on main is left alone', () => {
  const app = mkdtempSync(join(tmpdir(), 'mig-')); mkdirSync(join(app, 'db/migrations'), { recursive: true });
  const git = (...a: string[]) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { cwd: app, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  const put = (f: string, s: string) => writeFileSync(join(app, 'db/migrations', f), s);
  const run = () => spawnSync('node', [bin('check-migrations.mjs')], { cwd: app, encoding: 'utf8', env: { ...process.env, MIGRATIONS_BASE: 'base' } });
  const bad = 'alter table app.orders add column a int;\nupdate app.people set b = 1 where b is null;';
  put('0001_old.sql', bad); git('init', '-q'); git('add', '.'); git('commit', '-qm', 'x'); git('branch', 'base');
  assert.equal(run().status, 0, run().stdout);
  put('0002_new.sql', bad); assert.match(run().stdout, /0002_new\.sql: locks orders and then runs "update app\.people/); assert.equal(run().status, 1);
  put('0002_new.sql', `-- locks-ok: ten rows\n${bad}`); assert.equal(run().status, 0, run().stdout);
  put('0002_new.sql', bad.split('\n').reverse().join('\n')); assert.equal(run().status, 0, run().stdout);
  put('0002_new.sql', 'create table app.t (a int);\nalter table app.t enable row level security;\ninsert into app.t select 1 from app.people;'); assert.equal(run().status, 0, run().stdout);
});
