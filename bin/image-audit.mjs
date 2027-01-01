#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// npx almash-image-audit [base-url]: the picture rules of src/seo/image-audit.ts (REQ-112). Exit 1 on a problem.
//
//   almash-image-audit                              the app's files, from its root: every picture in public/ (weight, format, name) and
//                                                   every <img> or <Image> in src/ with no alt
//   almash-image-audit https://shop.example.test    a running site: the pages of its sitemap and the pictures they show
//   options: --limit=60 (pages)   --needs-text=^/media/ (paths whose alt may not be empty)
import { readFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const { altProblems, fileProblem, imagesOf } = await import(import.meta.url.includes('/node_modules/') ? '../dist/seo/image-audit.js' : '../src/seo/image-audit.ts');

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.bmp': 'image/bmp', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'node_modules') yield* walk(p); } else yield p;
  }
}

/** The lines of a component where a picture has no alt (and no spread that could carry it). */
export function missingAlt(src) {
  const sf = ts.createSourceFile('x.tsx', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = [];
  const visit = (n) => {
    if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && /^(img|Image)$/.test(n.tagName.getText(sf))) {
      const props = n.attributes.properties;
      if (!props.some((p) => ts.isJsxSpreadAttribute(p) || p.name.getText(sf) === 'alt')) out.push(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

function auditFiles(root) {
  const bad = [];
  let pictures = 0;
  for (const f of walk(join(root, 'public'))) {
    const type = TYPES[extname(f).toLowerCase()];
    if (!type) continue;
    pictures++;
    const url = `/${relative(join(root, 'public'), f)}`;
    const why = fileProblem(url, { status: 200, type, bytes: statSync(f).size });
    if (why) bad.push(`public${url}: ${why}`);
  }
  for (const f of walk(join(root, 'src'))) {
    if (!f.endsWith('.tsx') || f.endsWith('.test.tsx')) continue;
    for (const line of missingAlt(readFileSync(f, 'utf8'))) bad.push(`${relative(root, f)}:${line}: a picture with no alt`);
  }
  return { bad, checked: `${pictures} pictures in public/` };
}

async function auditSite(base, limit, needsText) {
  const get = async (u) => { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 almash-image-check', accept: 'image/avif,image/webp,text/html,*/*' }, signal: AbortSignal.timeout(60_000) });
    return { status: r.status, type: (r.headers.get('content-type') ?? '').split(';')[0], body: Buffer.from(await r.arrayBuffer()) }; };
  const each = async (list, f) => { const q = [...list]; await Promise.all(Array.from({ length: 4 }, async () => { for (let x = q.shift(); x !== undefined; x = q.shift()) await f(x); })); };
  const locs = async (u) => { const r = await get(u); return r.status === 200 ? [...r.body.toString('utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&')) : []; };
  // a sitemap index lists sitemaps; every page is read on the origin that was asked for, whatever origin the sitemap names
  const here = (u) => { const x = new URL(u, base); return base + x.pathname + x.search; };
  const paths = [];
  for (const u of await locs(`${base}/sitemap.xml`)) paths.push(...(/\.xml$/.test(u) ? await locs(here(u)) : [u]));
  // an even sample, so every kind of page is read
  const step = Math.max(1, Math.floor(paths.length / limit));
  const pages = [...new Set([`${base}/`, ...paths.filter((_, i) => i % step === 0).slice(0, limit).map(here)])];
  const bad = [], files = new Set();
  await each(pages, async (p) => {
    const r = await get(p);
    if (r.status !== 200) { bad.push(`${p}: the page answers ${r.status}`); return; }
    const imgs = imagesOf(r.body.toString('utf8'));
    for (const b of altProblems(imgs, needsText)) bad.push(`${p}: ${b}`);
    for (const i of imgs) { const u = new URL(i.url, p); if (u.origin === new URL(base).origin) files.add(u.href); }
  });
  await each(files, async (u) => { const r = await get(u).catch(() => ({ status: 0, type: '', body: Buffer.alloc(0) })); const why = fileProblem(u, { status: r.status, type: r.type, bytes: r.body.length }); if (why) bad.push(`${u}: ${why}`); });
  return { bad, checked: `${pages.length} pages, ${files.size} pictures` };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const base = args.find((a) => !a.startsWith('--'))?.replace(/\/$/, '');
  const { bad, checked } = base ? await auditSite(base, Number(opt('limit') ?? 60), opt('needs-text') ? new RegExp(opt('needs-text')) : undefined) : auditFiles(process.cwd());
  for (const b of bad) console.log(`FAIL ${b}`);
  console.log(`image-audit: ${checked}, ${bad.length} problems`);
  process.exit(bad.length ? 1 : 0);
}
