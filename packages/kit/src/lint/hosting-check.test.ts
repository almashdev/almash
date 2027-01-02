import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const CHECK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'check-text.sh');
const run = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'hosting-'));
  try {
    execFileSync('git', ['init', '-q', dir]);
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
    execFileSync('git', ['add', '-A'], { cwd: dir });
    const r = spawnSync('bash', [CHECK], { cwd: dir, encoding: 'utf8' });
    return { ok: r.status === 0, out: r.stdout + r.stderr };
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const CLEAN = { 'package.json': '{"dependencies":{"next":"16"}}', 'src/a.ts': 'export const a = 1;\n', '.github/workflows/ci.yml': 'run: ssh x@${{ secrets.DEPLOY_HOST }}\n' };

test('a site on the Almash server passes', () => { const r = run(CLEAN); assert.ok(r.ok, r.out); });

for (const [name, files] of Object.entries({
  'vercel.json': { 'vercel.json': '{}' },
  'a Workers config': { 'web/wrangler.jsonc': '{}' },
  'a Vercel package': { 'package.json': '{"dependencies":{"@vercel/analytics":"1"}}' },
  'the server address from a variable': { '.github/workflows/ci.yml': 'run: ssh x@${{ secrets.DEPLOY_HOST || vars.DEPLOY_HOST }}\n' },
  'hosted Supabase': { 'src/a.ts': "export const u = 'https://abcdefghijklmnopqrst.supabase.co';\n" }
})) test(`${name} is refused`, () => { const r = run({ ...CLEAN, ...files }); assert.ok(!r.ok); assert.match(r.out, /HOSTING CHECK FAILED/); });

// REQ-156: "10:00 a.m.." is refused in every form it was written in
for (const line of ['Done {when(a)}. Then', 'Done {when(a)}.{b}', "`${l.map((v) => at(v)).join(', ')}.`", "[a, when(b)].join(' ').concat('.')"])
  test(`a doubled full stop is refused: ${line}`, () => { const r = run({ ...CLEAN, 'src/b.tsx': `export const b = ${line};\n` }); assert.ok(!r.ok); assert.match(r.out, /a time before a full stop gives two/); });
test('one full stop after a time passes', () => { const r = run({ ...CLEAN, 'src/b.tsx': 'Done {stop(when(a))}{b}\n' }); assert.ok(r.ok, r.out); });
