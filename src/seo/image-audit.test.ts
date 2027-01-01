import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { altProblems, fileProblem, imagesOf } from './image-audit.ts';

const BIN = fileURLToPath(new URL('../../bin/image-audit.mjs', import.meta.url));
const webp = { status: 200, type: 'image/webp', bytes: 1000 };

test('a picture keeps WebP, under 200 KB, a name that says something and an open address (REQ-112)', () => {
  assert.equal(fileProblem('/photos/red-mug.webp', webp), null);
  assert.equal(fileProblem('/photos/red-mug.webp', { ...webp, bytes: 200_001 }), '200 KB, over 200');
  assert.equal(fileProblem('/photos/red-mug.jpg', { ...webp, type: 'image/jpeg' }), 'image/jpeg, not WebP');
  assert.equal(fileProblem('/icon-192.png', { ...webp, type: 'image/png' }), null);
  assert.equal(fileProblem('/brand/wordmark-mail.png', { ...webp, type: 'image/png' }), null);
  assert.equal(fileProblem('/email/logo.png', { ...webp, type: 'image/png' }), null);
  assert.equal(fileProblem('/iconic-van.png', { ...webp, type: 'image/png' }), 'image/png, not WebP');
  assert.equal(fileProblem('/photos/IMG_2041.webp', webp), 'its file name says nothing');
  assert.equal(fileProblem('/api/photo/1.webp', webp), 'its address is closed to crawlers (/api/)');
  assert.equal(fileProblem('/a.webp', { ...webp, status: 404 }), 'answers 404');
});

test('alt: missing is a problem, empty is one only for the pictures that need text (REQ-112)', () => {
  const imgs = imagesOf('<img src="/a.webp"><img alt="" src="/deco.webp"><img alt="" src="/media/p.webp" srcset="/media/p-1.webp 1x, /media/p-2.webp 2x">');
  assert.deepEqual(altProblems(imgs), ['/a.webp: no alt text']);
  assert.deepEqual(altProblems(imgs, /^\/media\//), ['/a.webp: no alt text', '/media/p.webp: no alt text', '/media/p-2.webp: no alt text']);
});

test('the command reads an app\'s files', () => {
  const app = mkdtempSync(join(tmpdir(), 'img-'));
  mkdirSync(join(app, 'public')); mkdirSync(join(app, 'src'));
  writeFileSync(join(app, 'public/red-mug.webp'), 'x');
  writeFileSync(join(app, 'src/a.tsx'), 'export const A = (p: object) => <><img src="/red-mug.webp" alt="A red mug" /><img {...p} /></>');
  const run = () => spawnSync('node', ['--experimental-strip-types', '--no-warnings', BIN], { cwd: app, encoding: 'utf8' });
  assert.equal(run().status, 0, run().stdout);
  writeFileSync(join(app, 'public/big-van.png'), Buffer.alloc(200_001));
  writeFileSync(join(app, 'src/b.tsx'), 'export const B = () => <Image src="/red-mug.webp" />');
  const bad = run();
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /public\/big-van\.png: 200 KB, over 200/);
  assert.match(bad.stdout, /src\/b\.tsx:1: a picture with no alt/);
});

test('the command reads a running site from its sitemap', async () => {
  const site = createServer((req, res) => {
    if (req.url === '/sitemap.xml') return res.end('<urlset><url><loc>https://shop.example.test/mugs</loc></url></urlset>');
    if (req.url === '/big.webp') { res.setHeader('content-type', 'image/webp'); return res.end(Buffer.alloc(200_001)); }
    res.setHeader('content-type', 'text/html'); res.end(req.url === '/mugs' ? '<img src="/big.webp">' : '<h1>Home</h1>');
  });
  await new Promise<void>((r) => site.listen(0, '127.0.0.1', () => r()));
  const out = await new Promise<{ code: number | null; text: string }>((done) => {
    const c = spawn('node', ['--experimental-strip-types', '--no-warnings', BIN, `http://127.0.0.1:${(site.address() as AddressInfo).port}`]);
    let text = ''; c.stdout.on('data', (d) => (text += d)); c.on('close', (code) => done({ code, text }));
  });
  site.close();
  assert.equal(out.code, 1);
  assert.match(out.text, /\/mugs: \/big\.webp: no alt text/);
  assert.match(out.text, /big\.webp: 200 KB, over 200/);
  assert.match(out.text, /2 pages, 1 pictures, 2 problems/);
});
