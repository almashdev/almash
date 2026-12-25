#!/usr/bin/env node
// No SEO page ever runs off the side of the screen (kit REQ-081, the owner, Dec 6: "the text floods off the side of the screen, which
// should never happen ... I don't want to ever see that again"). Reads the site's sitemaps, groups the URLs by shape (the
// path with its slugs as wildcards), and opens the first page of each shape plus the ones with the longest paths (long model
// and place names break layouts first). Each page is measured at 375 and 1440 with the stylesheet's `overflow-x: clip`
// safety net lifted, so the cause is found, not hidden. It fails on:
//   - a page wider than the window (any element past the right edge, outside a fixed box or a scroller),
//   - text cut off inside its own box (a block whose text is wider than the box and the box clips it, with no ellipsis),
//   - on a phone, a box in the page's data parts that scrolls sideways (a wide table) unless it is a scroll-snap carousel,
//   - any of these once a 90-character unbroken word is added to the page's text (the long web address case).
// Ported from CarmaCars web/tests/lint/seo-overflow.mjs; keep the two in step. Every brand runs it in CI against its built
// site and after each deploy against the live one. --scope names the brand's SEO page bodies (the long-word pass adds its
// word there; the kit's board and questions are always in it).
// Parts marked aria-hidden="true" (decorations such as a moving ticker) are not checked.
//   BASE_URL=http://localhost:3000 npx almash-seo-overflow [--per-shape 3] [--max-pages 120] [--max-files 16] [--urls a,b] [--scope '.page-body, .seo']
import fs from 'node:fs';
import { chromium } from '@playwright/test'; // the brand's own e2e dependency

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const PER_SHAPE = Number(arg('--per-shape', '3'));
const MAX_PAGES = Number(arg('--max-pages', '80'));
const MAX_FILES = Number(arg('--max-files', '16'));
const EXTRA = (arg('--urls', '') ?? '').split(',').filter(Boolean);
const WIDTHS = [375, 1440];
// the page parts whose text comes from data (the SEO and car page bodies): the long-word pass adds its word only here
const SCOPE = ['.vz', '.vz-faq', ...(arg('--scope', '') ?? '').split(',').map((x) => x.trim()).filter(Boolean)].join(', ');

const get = async (u) => { const r = await fetch(u, { redirect: 'follow' }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.text(); };
const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
// the site's own path for a sitemap URL (sitemaps name the live origin; the check runs against BASE)
const local = (u) => { try { const x = new URL(u); return BASE + x.pathname + x.search; } catch { return null; } };

// The sitemap files are sampled, not all read: round robin over their families (files of one family hold the same page
// shapes), at most --max-files, 4 at a time, 60 s each. A brand with
// millions of URLs is sampled in about a minute instead of reading every file (Dec 6: 106 files took 28 minutes).
async function sitemapUrls() {
  const robots = await get(`${BASE}/robots.txt`).catch(() => '');
  let level = [...robots.matchAll(/^sitemap:\s*(\S+)/gim)].map((m) => local(m[1])).filter(Boolean);
  if (!level.length) level = [`${BASE}/sitemap.xml`];
  const read = (f) => Promise.race([get(f), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 60000))]).catch(() => '');
  // a family is the file's folder and the first two words of its name, digits dropped: sitemap-places-bodyshop.brake.1.xml and
  // sitemap-places-detailing.wash.2.xml are "sitemap-places", sitemaps/core-7.xml is "sitemaps/core"
  const family = (f) => { const p = new URL(f).pathname; const dir = p.slice(0, p.lastIndexOf('/') + 1); return dir + p.slice(dir.length).replace(/\d+/g, '').split(/[-._]+/).filter(Boolean).slice(0, 2).join('-'); };
  const seen = new Set(); const pages = []; let files = 0;
  // level by level: an index found among the files read adds its own files to the next round
  for (let depth = 0; level.length && depth < 4 && files < MAX_FILES; depth++) {
    // round robin over the families (the first file of each, then the second of each, ...), so a small budget still sees
    // every family and a large one sees more of each
    const by = new Map(); for (const f of level) if (!seen.has(f)) (by.get(family(f)) ?? by.set(family(f), []).get(family(f))).push(f);
    const lists = [...by.values()]; const pick = [];
    for (let r = 0; pick.length < MAX_FILES - files && lists.some((l) => l.length > r); r++) for (const l of lists) if (l[r] && pick.length < MAX_FILES - files) pick.push(l[r]);
    files += pick.length; pick.forEach((f) => seen.add(f));
    const next = [];
    for (let i = 0; i < pick.length; i += 4) {
      for (const xml of await Promise.all(pick.slice(i, i + 4).map(read))) {
        const to = /<sitemapindex/.test(xml) ? next : pages;
        for (const u of locs(xml)) { const l = local(u); if (l) to.push(l); }
      }
    }
    level = next;
  }
  return pages;
}

// a shape is the path with every slug after the first segment as a wildcard: /cars/toyota/rav4/2023 -> /cars/*/*/*
const shape = (u) => { const p = new URL(u).pathname.split('/').filter(Boolean); return '/' + p.map((s, i) => (i === 0 ? s : '*')).join('/'); };

function sample(urls) {
  const by = new Map();
  for (const u of urls) { const k = shape(u); (by.get(k) ?? by.set(k, []).get(k)).push(u); }
  const out = [];
  for (const list of by.values()) {
    const longest = [...list].sort((a, b) => b.length - a.length);
    for (const u of [list[0], ...longest]) { if (out.filter((x) => shape(x) === shape(u)).length >= PER_SHAPE) break; if (!out.includes(u)) out.push(u); }
  }
  return out.slice(0, MAX_PAGES);
}

/** What runs off the edge on this page, or an empty list. A page still settling (a late panel, an animation frame) is measured
 *  again after a short wait: only what stays wide is reported, so a run gives the same answer every time. */
async function measure(page) {
  const first = await measureOnce(page);
  if (!first.length) return first;
  await page.waitForTimeout(500);
  const second = await measureOnce(page);
  return second.length ? second : [];
}

async function measureOnce(page) {
  const net = await page.addStyleTag({ content: 'html, body { overflow-x: visible !important; }' }).catch(() => null);
  try {
    return await page.evaluate((scope) => {
      const w = window.innerWidth; const bad = [];
      const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${String(e.getAttribute('class') ?? '').trim() ? '.' + String(e.getAttribute('class')).trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
      const text = (e) => (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
      const scroller = (cs) => cs.overflowX === 'auto' || cs.overflowX === 'scroll';
      const inside = (e) => {
        for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (cs.position === 'fixed' || scroller(cs)) return true;
          if (cs.overflowX !== 'visible' && a !== document.body && a.getBoundingClientRect().right <= w + 0.5) return true;
        }
        return getComputedStyle(e).position === 'fixed' || !!e.closest('[aria-hidden="true"]'); // a decoration hidden from readers (a ticker) may run on
      };
      if (document.documentElement.scrollWidth > w) {
        const wide = [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 0.5 && getComputedStyle(e).visibility !== 'hidden' && !inside(e); })
          .filter((e, _i, all) => !all.some((o) => o !== e && e.contains(o)));
        for (const e of wide.slice(0, 4)) bad.push(`past the edge: ${name(e)} right=${Math.round(e.getBoundingClientRect().right)} "${text(e)}"`);
        if (!wide.length) {
          // name what sits past the edge even when a rule above excuses it, so a failure can be traced
          const past = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > w + 0.5).slice(0, 3)
            .map((e) => { const cs = getComputedStyle(e); return `${name(e)} right=${Math.round(e.getBoundingClientRect().right)} position=${cs.position} transform=${cs.transform === 'none' ? 'none' : 'set'}`; });
          bad.push(`page ${document.documentElement.scrollWidth - w}px wider than the window (a pseudo-element or animation)${past.length ? '; past the edge: ' + past.join(' | ') : ''}`);
        }
      }
      // text cut off by a clipping box (overflow hidden or clip, not a scroller, not an ellipsis): a block holding text whose
      // right edge passes the box's right edge, or a clipping box whose own text is wider than it. 1px boxes are screen-reader text.
      const clipper = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (scroller(cs) || cs.position === 'fixed') return null; if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && a.clientWidth > 2) return a; } return null; };
      const own = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const seen = new Set();
      for (const e of document.querySelectorAll('body *')) {
        if (bad.length > 8) break;
        if (!own(e) || e.closest('[aria-hidden="true"]')) continue;
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.textOverflow === 'ellipsis' || e.getBoundingClientRect().width <= 2 || e.closest('[aria-hidden="true"]')) continue; // a decorative ticker (aria-hidden) is meant to run past its box
        if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && e.scrollWidth > e.clientWidth + 1) { bad.push(`text cut off: ${name(e)} ${e.scrollWidth}px in ${e.clientWidth}px "${text(e)}"`); continue; }
        const c = clipper(e); if (!c || seen.has(c)) continue;
        if (getComputedStyle(c).textOverflow === 'ellipsis') continue;
        if (e.getBoundingClientRect().right > c.getBoundingClientRect().right + 1 && e.getBoundingClientRect().left < c.getBoundingClientRect().right) { seen.add(c); bad.push(`text cut off by ${name(c)}: ${name(e)} "${text(e)}"`); }
      }
      // a box in the page's data parts that scrolls sideways hides text past its edge on a phone (a wide table read as text cut
      // off, Dec 6); carousels (scroll-snap) are meant to scroll
      if (w < 768) for (const e of document.querySelectorAll(`:is(${scope}) *`)) {
        const cs = getComputedStyle(e);
        if (!scroller(cs) || cs.scrollSnapType !== 'none' || e.clientWidth <= 2 || e.closest('nav, [aria-hidden="true"]')) continue; // a strip of page links scrolls by design
        if (e.scrollWidth > e.clientWidth + 1) bad.push(`scrolls sideways: ${name(e)} ${e.scrollWidth}px in ${e.clientWidth}px "${text(e)}"`);
        if (bad.length > 8) break;
      }
      return bad;
    }, SCOPE);
  } finally { await net?.evaluate((e) => e.remove()).catch(() => {}); }
}

const urls = [...EXTRA.map((u) => (u.startsWith('http') ? u : BASE + u)), ...sample(await sitemapUrls())];
if (!urls.length) { console.error('seo-overflow: no pages found in the sitemaps'); process.exit(1); }
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); // CHROME_PATH: the runner's own Chrome, as the brands' e2e uses
const fails = [];
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  for (const u of urls) {
    const open = () => page.goto(u, { waitUntil: 'load', timeout: 60000 }).catch((e) => ({ status: () => String(e.message).slice(0, 80) }));
    let r = await open();
    // the site's own crowd limit asks a fast reader to wait (429 with Retry-After): wait as asked, at most a minute, then go on
    for (let i = 0; i < 3 && r?.status?.() === 429; i++) { await page.waitForTimeout(Math.min(60, Math.max(5, Number(r.headers?.()['retry-after']) || 20)) * 1000); r = await open(); }
    if (r?.status?.() !== 200) { fails.push(`${u} at ${width}: answered ${r?.status?.()}`); continue; }
    for (const b of await measure(page)) fails.push(`${u.replace(BASE, '')} at ${width}: ${b}`);
    // the worst text real data brings (a long web address, a part number): one unbroken 90-character word added to every
    // paragraph, list item, heading and term of the page's data parts (--scope); a box that cannot wrap it shows here even when the test data is short
    if (width === WIDTHS[0]) {
      await page.evaluate((scope) => { for (const e of [...document.querySelectorAll(`:is(${scope}) :is(p, li, dt, dd, h1, h2, h3, h4, figcaption)`)].slice(0, 600)) e.append(' https://example.test/' + 'a'.repeat(70)); }, SCOPE);
      for (const b of await measure(page)) fails.push(`${u.replace(BASE, '')} at ${width} with a long word in the text: ${b}`);
    }
  }
  await ctx.close();
}
await browser.close();
console.log(`seo-overflow: ${urls.length} pages x ${WIDTHS.join(' and ')}, ${fails.length} problem(s)`);
for (const f of fails) console.log(`  ${f}`);
process.exit(fails.length ? 1 : 0);
