// The one repair the guard lets through: a number that two merges left twice on main (platform REQ-136).
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../../bin/check-migrations.mjs', import.meta.url));
const sql = (n: number, what = 'select 1;') => `-- ${String(n).padStart(4, '0')} a change\n${what}\nupdate app.schema_marker set version = ${n}, applied_at = now();\n`;

test('a number twice on main: only the second file may move, unchanged, after everything on main', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mig-'));
  const at = (f: string) => join(dir, 'db/migrations', f);
  const git = (day: number, ...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...a],
    { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: `2026-01-0${day}T00:00:00Z` }, stdio: 'pipe' });
  const run = () => spawnSync(process.execPath, [BIN], { cwd: dir, encoding: 'utf8', env: { ...process.env, MIGRATIONS_BASE: 'base', MIGRATIONS_DIR: 'db/migrations' } });
  try {
    git(1, 'init', '-q');
    mkdirSync(join(dir, 'db/migrations'), { recursive: true });
    writeFileSync(at('0001_first.sql'), sql(1));
    git(1, 'add', '.'); git(1, 'commit', '-qm', 'first');
    writeFileSync(at('0001_second.sql'), sql(1, 'select 2;'));
    git(2, 'add', '.'); git(2, 'commit', '-qm', 'second'); git(2, 'branch', 'base');
    assert.equal(run().status, 1, 'left as it is, it fails');

    renameSync(at('0001_second.sql'), at('0002_second.sql')); writeFileSync(at('0002_second.sql'), sql(2, 'select 2;'));
    const ok = run();
    assert.equal(ok.status, 0, ok.stdout);

    writeFileSync(at('0002_second.sql'), sql(2, 'select 3;'));
    assert.match(run().stdout, /0001_second\.sql: on base but removed or renamed/, 'other words are another migration');

    writeFileSync(at('0001_second.sql'), sql(1, 'select 2;')); rmSync(at('0002_second.sql'));
    renameSync(at('0001_first.sql'), at('0002_first.sql')); writeFileSync(at('0002_first.sql'), sql(2));
    assert.match(run().stdout, /0001_first\.sql: on base but removed or renamed/, 'the first one is applied already and stays');

    // merged with merge commits: the one written later reached main first, and is the one that stays
    git(3, 'checkout', '-q', '-f', 'base'); git(3, 'clean', '-fdq'); git(3, 'checkout', '-q', '-b', 'late', 'base~1');
    writeFileSync(at('0002_late.sql'), sql(2, 'delete from t where year < 2;')); git(3, 'add', '.'); git(3, 'commit', '-qm', 'late');
    git(4, 'checkout', '-q', '-b', 'early', 'base~1');
    writeFileSync(at('0002_early.sql'), sql(2, 'select 4;')); git(4, 'add', '.'); git(4, 'commit', '-qm', 'early');
    git(5, 'checkout', '-q', '-b', 'main2', 'base~1'); writeFileSync(at('rehash.conf'), '');
    git(5, 'merge', '-q', '--no-ff', '-m', 'm1', 'early'); git(6, 'merge', '-q', '--no-ff', '-m', 'm2', 'late');
    git(6, 'branch', '-f', 'base', 'main2');
    renameSync(at('0002_early.sql'), at('0003_early.sql')); writeFileSync(at('0003_early.sql'), sql(3, 'select 4;'));
    assert.match(run().stdout, /0002_early\.sql: on base but removed or renamed/, 'it reached main first');
    writeFileSync(at('0002_early.sql'), sql(2, 'select 4;')); rmSync(at('0003_early.sql')); rmSync(at('0002_late.sql'));
    writeFileSync(at('0003_late.sql'), sql(3, 'delete from t where year < 2;'));
    const late = run();
    assert.equal(late.status, 0, late.stdout);
    writeFileSync(at('0003_late.sql'), sql(3, 'delete from t where year < 3;'));
    assert.equal(run().status, 1, 'a number inside the work itself is a change');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
