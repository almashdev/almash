#!/usr/bin/env node
// npx almash-sitemap-check <base-url> [--per-kind=5] [--origin=https://shop.example.test] [--only=/sitemap-grid.xml]
// Draws random addresses from every kind of sitemap file (REQ-134) and asks for each: it must answer 200 at that address, say index
// and name itself as canonical. A kind is a file name without its number (core-12.xml is `core`). Exit 1 when one does not.
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = args.find((a) => !a.startsWith('--'))?.replace(/\/$/, '');
if (!base) { console.error('usage: almash-sitemap-check <base-url> [--per-kind=5] [--origin=https://site]'); process.exit(2); }
const per = Number(opt('per-kind', 5));
const un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&(apos|#39|#x27);/g, "'").replace(/&amp;/g, '&');
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => un(m[1]));
const pathOf = (u) => { const x = new URL(u, base); return x.pathname + x.search; };
const some = (list, n) => { const a = [...list]; const out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; };
const get = async (path, tries = 4) => {
  for (let i = 1; ; i++) {
    const r = await fetch(base + path, { redirect: 'manual', headers: { 'user-agent': 'almash-sitemap-check' }, signal: AbortSignal.timeout(60_000) });
    if (r.status !== 503 || i >= tries) return { status: r.status, headers: r.headers, text: await r.text() };
    await new Promise((d) => setTimeout(d, 2000 * i));
  }
};
const bad = []; const fail = (where, what) => bad.push(`FAIL ${where}  ${what}`);
const robots = await get('/robots.txt');
const origin = opt('origin', null) ?? (/^Sitemap:\s*(https?:\/\/[^/\s]+)/im.exec(robots.text)?.[1] ?? base);
const only = opt('only', null);
const maps = only ? only.split(',') : [...robots.text.matchAll(/^Sitemap:\s*(\S+)/gim)].map((m) => pathOf(m[1]));
if (!maps.length) fail('/robots.txt', 'names no sitemap');
const kinds = new Map(); let files = 0;
const kindOf = (p) => p.replace(/[-/]?\d+(?=\.xml$)/, '');
for (const m of maps) {
  const r = await get(m); if (r.status !== 200) { fail(m, `answers ${r.status}`); continue; }
  if (!/<sitemapindex/.test(r.text)) { kinds.set(m, { files: [m], text: r.text }); files++; continue; }
  const list = locs(r.text).map(pathOf); files += list.length;
  if (list.length > 50_000) fail(m, `names ${list.length} files`);
  for (const f of list) { const k = kindOf(f); (kinds.get(k) ?? kinds.set(k, { files: [] }).get(k)).files.push(f); }
}
let checked = 0;
for (const [kind, k] of kinds) {
  // the first file, the last one and one between: a file past its end or a wrong count shows at the edges
  const pick = [...new Set([k.files[0], k.files.at(-1), ...some(k.files, 1)])]; const pages = [];
  for (const f of pick) {
    const r = k.text ? { status: 200, text: k.text } : await get(f);
    if (r.status !== 200) { fail(f, `answers ${r.status}`); continue; }
    const l = locs(r.text); if (l.length > 50_000) fail(f, `holds ${l.length} addresses`);
    if (!l.length) fail(f, 'is empty');
    if (new Set(l).size !== l.length) fail(f, 'names an address twice');
    pages.push(...some(l, Math.ceil(per / pick.length)));
  }
  let ok = 0;
  for (const u of pages) {
    const p = pathOf(u), r = await get(p); checked++; const before = bad.length;
    if (r.status !== 200) fail(p, `answers ${r.status}${r.headers.get('location') ? ` to ${r.headers.get('location')}` : ''}`);
    else {
      const tag = (name) => [...r.text.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).filter((t) => new RegExp(`name=["']?${name}["' >]`, 'i').test(t)).join(' ');
      if (/noindex/i.test(tag('robots') + tag('googlebot') + (r.headers.get('x-robots-tag') ?? ''))) fail(p, 'says noindex');
      const c = [...r.text.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).find((t) => /rel=["']?canonical/i.test(t)); const href = c && un(/href=["']([^"']+)/i.exec(c)?.[1] ?? '');
      if (!href) fail(p, 'has no canonical');
      else if (decodeURI(href).replace(/\/$/, '') !== decodeURI(origin + p).replace(/\/$/, '')) fail(p, `names ${href} as canonical`);
    }
    if (bad.length === before) ok++;
  }
  console.log(`${kind}: ${k.files.length} file${k.files.length === 1 ? '' : 's'}, ${ok} of ${pages.length} pages right`);
}
for (const b of bad) console.log(b);
console.log(`\n${files} sitemap files, ${checked} pages asked for, ${bad.length} problems`);
process.exit(bad.length ? 1 : 0);
