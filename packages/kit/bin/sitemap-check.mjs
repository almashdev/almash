#!/usr/bin/env node
// npx almash-sitemap-check <base-url> [--per-kind=5] [--origin=https://shop.example.test] [--only=/sitemap-grid.xml]
// Draws random addresses from every kind of sitemap file (REQ-134) and asks for each: it must answer 200 at that address, say index,
// name itself as canonical and not be closed by robots.txt (REQ-155). A kind is a file name without its number (core-12.xml is `core`). Exit 1 when one does not.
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
// the group for every crawler; the longest rule wins and Allow wins a tie, as the search engines read it
const rules = (txt) => { const out = []; let mine = false, head = false; for (const line of txt.split(/\r?\n/)) { const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line); if (!m) continue; const k = m[1].toLowerCase(), v = m[2].trim();
  if (k === 'user-agent') { if (!head) mine = false; head = true; if (v === '*') mine = true; } else { head = false; if (mine && v && (k === 'allow' || k === 'disallow')) out.push([k === 'allow', v]); } } return out; };
const shut = (list, path) => { let best = [true, '']; for (const [allow, v] of list) if (new RegExp('^' + v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/(?<!\\)\$(?!$)/g, '\\$')).test(path) && (v.length > best[1].length || (v.length === best[1].length && allow))) best = [allow, v]; return best[0] ? null : best[1]; };
const bad = []; const fail = (where, what) => bad.push(`FAIL ${where}  ${what}`);
const robots = await get('/robots.txt'); const closed = rules(robots.text);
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
    (k.seen ??= []).push(...(l.length > 2000 ? some(l.slice(0, 2000), 200) : l)); pages.push(...some(l, Math.ceil(per / pick.length)));
  }
  // the addresses of the files that were opened are matched with robots.txt too (200 of a large file), not only the few that are asked for
  for (const u of k.seen ?? []) { const r = shut(closed, pathOf(u)); if (r) fail(pathOf(u), `is closed by robots.txt (${r})`); }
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
