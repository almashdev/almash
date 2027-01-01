import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// @ts-ignore: a plain script
import { noSelectSearch } from '../../bin/component-rules.mjs';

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

test('a class name an ad blocker hides is refused; ids, test ids, slugs and other words that start with ad are not (REQ-112, REQ-1126)', async () => {
  const { adNames } = await import(BIN) as { adNames: (s: string, kind: 'css' | 'tsx' | 'ts') => Array<{ line: number; text: string }> };
  const names = (s: string, k: 'css' | 'tsx' | 'ts' = 'tsx') => adNames(s, k).map((x) => x.text);
  assert.deepEqual(names('/* .ad-old */\n.adm-a, .x .ad-card:hover { background: url(/x.ad-b.png) } .admin {} .read-more {}', 'css'), ['ad-card']);
  assert.deepEqual(names('const a = <p className="lead ad-empty" />; const b = <p className={`x ad-tile${w ? " is-warn" : ""} ${on ? "ad-on" : ""}`} />;'), ['ad-empty', 'ad-tile', 'ad-on']);
  assert.deepEqual(names("export const TONE = { paid: 'ad-b--dark' };", 'ts'), ['ad-b--dark']);
  assert.deepEqual(names('const a = <ul className="stats" data-testid="ad-balance"><select id="ad-c" name="ad-k" className={kind === "ad-slot" ? "adm-b" : "pi"} /></ul>;'), []);
  assert.deepEqual(names("export const D = { slug: 'ad-channels', path: '/x/ad-1.png' };", 'ts'), []);
  const app = mkdtempSync(join(tmpdir(), 'rules-'));
  mkdirSync(join(app, 'src'));
  writeFileSync(join(app, 'src/a.tsx'), 'export const A = () => <p className="ad-empty" />;');
  const r = spawnSync('node', [BIN], { cwd: app, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /src\/a\.tsx:1 {2}ad-name {2}ad-empty/);
});

test('a pattern no browser accepts is refused (REQ-149)', async () => {
  const { deadPatterns } = await import(BIN) as { deadPatterns: (s: string) => Array<{ line: number; text: string }> };
  assert.deepEqual(deadPatterns(String.raw`<input pattern="/[a-z/_\-]*" />` + '\n' + String.raw`<input pattern={'[0-9 -]{7}'} /><input pattern="/[a-z\/_\-]*" /><input pattern="[0-9]{6}" />`),
    [{ line: 1, text: String.raw`/[a-z/_\-]*` }, { line: 2, text: '[0-9 -]{7}' }]);
});

test('no kit class name starts with ad-', async () => {
  const { adNames } = await import(BIN) as { adNames: (s: string, kind: string) => unknown[] };
  const { readFileSync, readdirSync } = await import('node:fs');
  const src = fileURLToPath(new URL('..', import.meta.url));
  for (const f of readdirSync(src, { recursive: true }) as string[]) if (/\.(css|tsx|ts)$/.test(f) && !/\.test\.ts$/.test(f)) assert.deepEqual(adNames(readFileSync(join(src, f), 'utf8'), f.split('.').pop()!), [], f);
});

test("a server file may render a component of a 'use client' file but not read a value from it (REQ-112)", async () => {
  const app = mkdtempSync(join(tmpdir(), 'client-'));
  mkdirSync(join(app, 'src/features'), { recursive: true });
  const put = (f: string, s: string) => writeFileSync(join(app, f), s);
  const run = () => spawnSync('node', [BIN], { cwd: app, encoding: 'utf8' });
  put('src/features/Act.tsx', "// a form\n'use client'\nexport type State = { ok: boolean }\nexport const sinput = 'w-full'\nexport const field = 'x'\nexport function Act() { return null }");
  put('src/page.tsx', "import { Act, type State } from '@/features/Act'\nexport default function Page() { return <Act /> }");
  put('src/features/Own.tsx', "'use client'\nimport { sinput } from './Act'\nexport function Own() { return <p className={sinput} /> }");
  assert.equal(run().status, 0, run().stderr);
  put('src/page.tsx', "import { Act, sinput, field as f } from '@/features/Act'\nexport default function Page() { return <Act /> }");
  const bad = run();
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /src\/page\.tsx: sinput\n/);
  assert.match(bad.stderr, /src\/page\.tsx: field\n/);
  assert.doesNotMatch(bad.stderr, /: Act\n/);
});

test('a site with a drop-down mounts the searchable list in every html it draws (REQ-137)', () => {
  const page = { 'src/app/page.tsx': '<select name="a"><option>1</option></select>' };
  assert.equal(noSelectSearch({ ...page, 'src/app/layout.tsx': '<html><body>{children}</body></html>' }), 'src/app/layout.tsx');
  assert.equal(noSelectSearch({ ...page, 'src/app/layout.tsx': 'if (shop) return <html lang="en"><body><SelectSearch /></body></html>; return <html><body /></html>' }), 'src/app/layout.tsx');
  assert.equal(noSelectSearch({ ...page, 'src/app/layout.tsx': '<html><body><SelectSearch />{children}</body></html>' }), null);
  assert.equal(noSelectSearch({ 'src/app/page.tsx': '// a <select> by hand', 'src/app/layout.tsx': '<html />' }), null);
  // the site's words are read as code: a file type or an address does not hide what follows it
  assert.equal(noSelectSearch({ 'src/app/page.tsx': 'const a = <><input accept="image/*" /><a href="https://x.test"><select /></a></>; /* */', 'src/app/layout.tsx': '<html><SelectSearch /></html>' }), null);
  assert.equal(noSelectSearch({ ...page, 'src/app/layout.tsx': '<Shell>{children}</Shell>', 'src/ui/Shell.tsx': '<html><body /></html>' }), 'src/app/layout.tsx');
});
