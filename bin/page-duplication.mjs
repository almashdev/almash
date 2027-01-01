#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// npx almash-page-duplication <base-url>: how much text sibling pages share (REQ-112, src/seo/shared-text.ts). Reads the sitemaps,
// takes pages of each kind (the path with its slugs as wildcards) with the page listed next to each, and prints for each
// kind the words of a page and the share of its three-word phrases its sibling has too: the whole page, and its own text (without
// the blocks every page has). A high share on own text says the pages need facts of their own, or fewer common lines.
//   almash-page-duplication https://shop.example.test
//   options: --per-shape=3 (pairs of a kind)  --max-files=16  --max=70 (exit 1 when a kind's own text shares more, in percent)
//            --pairs=/a,/b,/c,/d (these pairs only)
import { shape, sitemapUrls } from './sitemap-urls.mjs';
const { comparePages, pageSections, siteBlocks } = await import(import.meta.url.includes('/node_modules/') ? '../dist/seo/shared-text.js' : '../src/seo/shared-text.ts');

const args = process.argv.slice(2);
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const base = args.find((a) => !a.startsWith('--'))?.replace(/\/$/, '');
const given = (opt('pairs') ?? '').split(',').filter(Boolean);
if (!base || given.length % 2) { console.error('usage: almash-page-duplication <base-url> [--per-shape=3] [--max-files=16] [--max=70] [--pairs=/a,/b]'); process.exit(2); }
const per = Number(opt('per-shape') ?? 3), max = opt('max') ? Number(opt('max')) : null;

const pairs = [];
if (given.length) for (let i = 0; i < given.length; i += 2) pairs.push([shape(base + given[i]), base + given[i], base + given[i + 1]]);
else {
  const by = new Map();
  for (const u of new Set(await sitemapUrls(base, Number(opt('max-files') ?? 16)))) { const k = shape(u); (by.get(k) ?? by.set(k, []).get(k)).push(u); }
  if (!by.size) { console.error(`page-duplication: no page found in the sitemaps of ${base}`); process.exit(2); }
  for (const [k, list] of by) {
    const n = Math.min(per, Math.floor(list.length / 2)); // spread over the list, each with the page beside it
    for (let i = 0; i < n; i++) { const at = Math.min(list.length - 2, Math.floor((i * list.length) / n)); pairs.push([k, list[at], list[at + 1]]); }
  }
}
// a site that says "too many requests" is asked again after the time it names (at most 60 s), twice
async function read(u, left = 2) {
  const r = await fetch(u, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 almash-page-duplication' }, signal: AbortSignal.timeout(60_000) }).catch(() => null);
  if (r?.status !== 429 || !left) return r;
  await new Promise((go) => setTimeout(go, 1000 * Math.min(60, Number(r.headers.get('retry-after')) || 20)));
  return read(u, left - 1);
}
const pages = new Map(), bad = [];
const queue = [...new Set(pairs.flatMap(([, a, b]) => [a, b]))];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let u = queue.shift(); u; u = queue.shift()) {
    const r = await read(u);
    if (r?.status === 200) pages.set(u, { kind: shape(u), path: u.slice(base.length), sections: pageSections(await r.text()) });
    else bad.push(`${u.slice(base.length)} answers ${r?.status ?? 'nothing'}`);
  }
}));
const blocks = siteBlocks([...pages.values()]);
const kinds = new Map();
for (const [k, a, b] of pairs) if (pages.has(a) && pages.has(b)) (kinds.get(k) ?? kinds.set(k, []).get(k)).push(comparePages(pages.get(a), pages.get(b), blocks));
const mid = (l) => [...l].sort((x, y) => x - y)[Math.floor(l.length / 2)], pct = (x) => `${Math.round(100 * x)}%`;
let over = 0;
for (const [k, l] of [...kinds].sort((x, y) => mid(y[1].map((c) => c.own)) - mid(x[1].map((c) => c.own)))) {
  const own = mid(l.map((c) => c.own)), high = max !== null && own * 100 > max, worst = l.reduce((x, y) => (y.own > x.own ? y : x));
  if (high) over++;
  console.log(`${high ? 'OVER ' : ''}${k}\t${mid(l.map((c) => c.words))} words, whole page ${pct(mid(l.map((c) => c.whole)))} shared, own text ${pct(own)} shared (most: ${worst.a} and ${worst.b}, ${pct(worst.own)})`);
}
for (const b of bad.slice(0, 10)) console.log(`NOT READ ${b}`);
if (bad.length > 10) console.log(`NOT READ ${bad.length - 10} more`);
console.log(`page-duplication: ${kinds.size} kinds of page, ${pages.size} pages read, ${blocks.size} blocks every page has${max === null ? '' : `, ${over} kinds over ${max}%`}`);
process.exit(over || !kinds.size ? 1 : 0);
