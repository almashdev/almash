import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../../bin/component-rules.mjs', import.meta.url));

test('a component defined twice or a fixed width of 320px fails; a scroll box with a reason and a baseline entry pass', () => {
  const app = mkdtempSync(join(tmpdir(), 'rules-'));
  mkdirSync(join(app, 'src'), { recursive: true }); mkdirSync(join(app, 'scripts'));
  const put = (f: string, s: string) => writeFileSync(join(app, f), s);
  const run = (...a: string[]) => spawnSync('node', [BIN, ...a], { cwd: app, encoding: 'utf8' });
  put('src/a.tsx', 'export function Card() { return <p style={{ width: 200 }} />; }');
  put('src/page.tsx', 'export default function Page() { return null; }');
  put('src/s.css', '/* adaptive-allow: scrolls in its own box */\n.t { min-width: 640px }\n.m { width: 500px; max-width: 100% }');
  assert.equal(run().status, 0);
  put('src/b.tsx', 'const Card = () => <p style={{ minWidth: 400 }} />; export default Card;');
  const bad = run();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Card is defined in 2 files/);
  assert.match(bad.stderr, /minWidth: 400/);
  execFileSync('node', [BIN, '--update', '--init'], { cwd: app });
  assert.equal(run().status, 0);
  put('src/c.tsx', 'export function Card() { return null; }');
  assert.equal(run().status, 1, 'the baseline does not cover a third copy');
});

test('the site builder icon left in place is recognised, a brand icon is not (REQ-090)', async () => {
  const { isPlaceholderIcon } = await import(BIN) as { isPlaceholderIcon: (b: Buffer, known?: Set<string>) => boolean };
  const { createHash } = await import('node:crypto');
  const starter = Buffer.from('starter');
  const known = new Set([createHash('sha256').update(starter).digest('hex')]);
  assert.equal(isPlaceholderIcon(starter, known), true);
  assert.equal(isPlaceholderIcon(Buffer.from('<svg/>')), false);
});
