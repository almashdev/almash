#!/usr/bin/env node
// Migrations are history: once a migration is on main it has been (or will be) applied to the live database, and editing it
// changes nothing there while making a fresh database differ from the live one. A fix is a new migration. (spec section 4.)
//
//   npx almash-check-migrations              names, unique numbers, and no migration on main changed or removed
//   MIGRATIONS_BASE=<ref> npx almash-check-migrations   compare with another ref (default origin/main)
//
// Checks: every file is NNNN_lower_snake.sql; no two share a number; every migration that exists on the base ref exists here
// with the same content. A branch that is behind main (main has newer migrations it has not merged) passes: only files
// present on both sides are compared. Without the base ref (no network, a shallow clone) the history check is skipped
// with a notice, never failed.
// One repair is allowed: two branches merged one after the other left the same number twice on main. A deploy stops
// there, or applies the first and skips the second, so the second moves, unchanged but for its number, to a number after everything on main.
// A migration that is not on the base ref yet also keeps its locks last (REQ-112, below).
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Run from the repository root (npx almash-check-migrations). MIGRATIONS_DIR overrides the folder (default db/migrations).
const ROOT = process.cwd();
const DIR = process.env.MIGRATIONS_DIR || 'db/migrations';
const BASE = process.env.MIGRATIONS_BASE || 'origin/main';
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).trim();

const numberOf = (path) => Number(path.slice(path.lastIndexOf('/') + 1).slice(0, 4));
/** The text without its own number in comment lines and in the marker, so a file that only got a new number compares as the same. */
const unnumbered = (sql, n) => sql.replace(/^\s*--.*$/gm, (l) => l.replaceAll(String(n).padStart(4, '0'), '#'))
  .replace(new RegExp(`(schema_marker set version = )0*${n}\\b`), '$1#');

const problems = [];
const files = readdirSync(join(ROOT, DIR)).filter((f) => f.endsWith('.sql')).sort();
const seen = new Map();
for (const f of files) {
  if (!/^\d{4}_[a-z0-9_]+\.sql$/.test(f)) problems.push(`${f}: name must be NNNN_lower_snake.sql`);
  const n = f.slice(0, 4);
  if (seen.has(n)) problems.push(`${f}: number ${n} is also used by ${seen.get(n)}`);
  else seen.set(n, f);
}

let base = null;
try { git('rev-parse', '--verify', '--quiet', `${BASE}^{commit}`); base = BASE; } catch {
  try { git('fetch', '--quiet', '--depth=1', 'origin', 'main'); git('rev-parse', '--verify', '--quiet', 'FETCH_HEAD^{commit}'); base = 'FETCH_HEAD'; } catch { base = null; }
}
let compared = 0;
let fresh = [];
if (base) {
  const blobs = (ref) => new Map(git('ls-tree', '-r', ref, '--', `${DIR}/`).split('\n').filter(Boolean).map((l) => {
    const [meta, path] = l.split('\t'); return [path, meta.split(' ')[2]];
  }));
  const before = blobs(base);
  const now = new Map(files.map((f) => [`${DIR}/${f}`, git('hash-object', `${DIR}/${f}`)]));
  fresh = files.filter((f) => !before.has(`${DIR}/${f}`));
  const last = Math.max(0, ...[...before.keys()].map(numberOf).filter(Number.isInteger));
  // first parent: when it reached main, not when it was written on its branch
  const added = (path) => Number(git('log', '--first-parent', '-m', '--diff-filter=A', '--format=%ct', base, '--', path).split('\n').pop() || 0);
  /** Main holds this number twice, this file came second, and the same text stands here under a number after everything on main. */
  const moved = (path) => {
    const twin = [...before.keys()].find((p) => p !== path && numberOf(p) === numberOf(path));
    if (!twin || !now.has(twin) || added(twin) >= added(path)) return false;
    const name = path.slice(path.lastIndexOf('/') + 5), to = fresh.find((f) => f.slice(4) === name && Number(f.slice(0, 4)) > last);
    return !!to && unnumbered(git('show', `${base}:${path}`), numberOf(path)) === unnumbered(readFileSync(join(ROOT, DIR, to), 'utf8').trim(), Number(to.slice(0, 4)));
  };
  for (const [path, blob] of before) {
    if (!now.has(path) && moved(path)) { console.log(`notice: ${path} shared its number on ${BASE} and has a new one here`); continue; }
    if (!now.has(path)) { problems.push(`${path}: on ${BASE} but removed or renamed here (an applied migration stays)`); continue; }
    compared++;
    if (now.get(path) !== blob) problems.push(`${path}: changed since ${BASE}; write a new migration instead of editing an applied one`);
  }
} else {
  console.log(`notice: ${BASE} is not available here, so the history check was skipped`);
}

// A migration is one transaction: a table it alters stays locked until the file ends, and every page that reads it waits. What locks a
// table that exists already comes last; slow work (an update, a delete, a copy of rows) goes before it, or in the next file when it
// needs the change. A small table that is known to be quick: write "locks-ok: <reason>" in a comment of the file.
const NAME = String.raw`(?:public\.|app\.)?"?(\w+)"?`;
const LOCKS = new RegExp(String.raw`^(?:alter table (?:if exists )?(?:only )?|truncate (?:table )?|(?:drop trigger|(?:create|alter|drop) policy) (?:if exists )?(?:"[^"]+"|\w+) on )${NAME}`, 'i');
const SLOW = /^(?:with\b[\s\S]*\b)?(?:update|delete from)\b|^insert into\b[\s\S]*\bfrom\b|^do\b[\s\S]*\b(?:update \w+(?: \w+)? set|delete from|insert into)\b/i;
// one row, or a list written in the file itself: quick whatever it stands behind
const QUICK = /^update (?:app\.)?schema_marker\b|^insert into\b(?![\s\S]*\b(?:from|join) (?!unnest\b|\(\s*values\b|jsonb?_)[\s\S])/i;
/** The file's statements, without comments; a quoted or dollar-quoted text never splits one. */
function statements(sql) {
  const out = []; let cur = '';
  for (const [t] of sql.matchAll(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|(\$\w*\$)[\s\S]*?\1|;|[^;'$/-]+|[\s\S]/g)) {
    if (t === ';') { out.push(cur); cur = ''; } else if (!/^(--|\/\*)/.test(t)) cur += t;
  }
  return [...out, cur].map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
}
/** The first slow statement that runs while a table locked before it stays locked, or null. */
function slowUnderLock(sql) {
  const made = new Set(); let lock = null;
  for (const st of statements(sql)) {
    const c = new RegExp(`^create (?:unlogged )?table (?:if not exists )?${NAME}`, 'i').exec(st);
    if (c) { made.add(c[1].toLowerCase()); continue; }
    const l = LOCKS.exec(st);
    if (l && !made.has(l[1].toLowerCase())) lock ??= l[1];
    else if (lock && SLOW.test(st) && !QUICK.test(st)) return { table: lock, statement: st.slice(0, 70) };
  }
  return null;
}
for (const f of fresh) {
  const sql = readFileSync(join(ROOT, DIR, f), 'utf8');
  const bad = /^\s*--.*locks-ok: \S/m.test(sql) ? null : slowUnderLock(sql);
  if (bad) problems.push(`${f}: locks ${bad.table} and then runs "${bad.statement}": pages that read ${bad.table} wait until the file ends. Put what locks a table last, or the slow part in the next file (or say why it is quick: -- locks-ok: <reason>)`);
}
// A pattern of PostgreSQL repeats at most 255 times: "{4,300}" is refused only when the line runs, so every save with a link failed (hub, Jan 1).
const REPEAT = /\{\d*,?(\d{3,})\}/g;
const tooMany = (sql) => [...sql.replace(/--[^\n]*|\$o\$[\s\S]*?\$o\$/g, '').matchAll(/(?:~\*?|regexp_\w+\(|similar to|substring\()[^\n]*/gi)].flatMap((l) => [...l[0].matchAll(REPEAT)].filter((m) => Number(m[1]) > 255).map((m) => m[0]))[0] ?? null;
for (const f of fresh) { const m = tooMany(readFileSync(join(ROOT, DIR, f), 'utf8')); if (m) problems.push(`${f}: a pattern repeats ${m}; PostgreSQL allows 255 at most and fails when the line runs. Check the length with length() instead`); }
for (const [sql, want] of [["if v !~ '^https://[^[:space:]]{4,300}$' then", '{4,300}'], ["if v !~ '^[a-z]{4,255}$' then", null], ["select '{296}'", null]]) if (tooMany(sql) !== want) problems.push(`check-migrations: the pattern check read "${sql}" wrong`);
// the check itself: the case that failed live, the right order, a table made in the file, and a lock word inside a function
for (const [sql, want] of [
  ["alter table settings add column a int; update vehicles set b = 1;", 'settings'],
  ["update vehicles set b = 1; alter table settings add column a int; select set_config('x', 'y', true);", null],
  ["create table t (a int); alter table t enable row level security; insert into t select 1 from vehicles;", null],
  ["drop trigger x on emails; create function f() returns void language sql as $f$ update a set b = 1; $f$;", null],
  ["alter table t add column a int; insert into app.door_area (a) select x from unnest(array['b']) x; update app.schema_marker set version = 2;", null],
  ["alter table t add column a int; insert into u select a from t;", 't'],
  ["drop trigger x on emails; -- why\nupdate emails set b = 'a;b';", 'emails'],
]) if ((slowUnderLock(sql)?.table ?? null) !== want) problems.push(`check-migrations: the lock check read "${sql.slice(0, 50)}" wrong`);

// "set app.staff_id = ''" as a function's own setting is refused to the server's postgres role, which is no superuser: it passes on a laptop
// and stops the release (Ajar, Jan 2). Set it inside the function with set_config() and put it back.
const ownSetting = (sql) => { const t = sql.replace(/--[^\n]*/g, '').replace(/(\$\w*\$)[\s\S]*?\1/g, '$$$$'); return t.split(';').filter((x) => /^\s*(create|alter)\s+(or\s+replace\s+)?(function|procedure)/i.test(x)).map((x) => /\bset\s+"?([a-z_]+\.[a-z_]+)"?\s*(=|to\b)/i.exec(x)?.[1]).find(Boolean) ?? null; };
for (const f of fresh) { const m = ownSetting(readFileSync(join(ROOT, DIR, f), 'utf8')); if (m) problems.push(`${f}: a function has the setting ${m} of its own; the server's postgres may not do that. Use set_config('${m}', ..., true) inside the function and put the old value back`); }
for (const [sql, want] of [["alter function app.f(text[]) set app.staff_id = '';", 'app.staff_id'], ["create function app.f() returns void language sql set search_path = app, pg_temp as $$ select 1 $$;", null], ["create function app.f() returns void language plpgsql as $$ begin set app.staff_id = ''; end $$;", null], ["update app.a set app.b = 1;", null]]) if (ownSetting(sql) !== want) problems.push(`check-migrations: the setting check read "${sql}" wrong`);

if (problems.length) {
  console.log(problems.join('\n'));
  console.log(`MIGRATIONS CHECK FAILED: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`migrations ok: ${files.length} files, ${compared} compared with ${base ?? 'nothing'}`);
