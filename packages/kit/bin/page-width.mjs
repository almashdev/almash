#!/usr/bin/env node
// No page scrolls sideways (kit REQ-089, the owner, Dec 7: "u can scroll sideways when u shouldnt be able to").
// Opens the home page and the pages it links to (same origin, breadth first, up to --max pages) plus any --urls at 375
// and 1440, and fails when a page can be scrolled sideways: the page is wider than the window, or the window moves when
// scrolled right. The report names the widest parts so the fix is one look away.
//   BASE_URL=http://localhost:3000 node node_modules/@almash/kit/bin/page-width.mjs [--urls /a,/b] [--max 40] [--skip /admin,/api]
import fs from 'node:fs';
import { chromium } from '@playwright/test'; // the brand's own e2e dependency

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const MAX = Number(arg('--max', '40'));
const EXTRA = (arg('--urls', '') ?? '').split(',').filter(Boolean);
const SKIP = ['/api', '/internal', '/sso', '/_next', '/admin', '/staff', '/account', '/crew', '/supplier', '/business', ...(arg('--skip', '') ?? '').split(',').filter(Boolean)];

/** Is the page wider than the window, and which parts reach past the right edge. */
function measure() {
  const de = document.documentElement, W = de.clientWidth;
  const wide = de.scrollWidth - W;
  const before = window.scrollX; window.scrollTo(200, 0); const moved = window.scrollX - before; window.scrollTo(before, 0);
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${String(e.getAttribute('class') ?? '').trim() ? '.' + String(e.getAttribute('class')).trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
  const parts = [];
  if (wide > 1 || moved > 0) {
    for (const e of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
      if (e.closest('[aria-hidden="true"]')) continue;
      const r = e.getBoundingClientRect(); if (r.width === 0) continue;
      if (r.right > W + 1 && !(e.parentElement && e.parentElement.getBoundingClientRect().right > W + 1)) parts.push(`${name(e)} (${Math.round(r.right - W)} px past)`);
      if (parts.length >= 5) break;
    }
  }
  return { wide, moved, parts };
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const fails = []; let looked = 0;
const skip = (p) => SKIP.some((s) => p === s || p.startsWith(s + '/')) || /\.(png|jpe?g|webp|svg|ico|xml|txt|pdf|json|css|js|mp4|webm)$/i.test(p);
// the pages to open: the home page, what it links to, then the --urls
const probe = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const queue = ['/', ...EXTRA], seen = new Set(queue);
for (let i = 0; i < queue.length && queue.length < MAX; i++) {
  const r = await probe.goto(BASE + queue[i], { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => null);
  if (!r || r.status() !== 200) continue;
  const links = await probe.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? ''));
  for (const h of links) {
    let u; try { u = new URL(h, BASE + queue[i]); } catch { continue; }
    if (u.origin !== new URL(BASE).origin || skip(u.pathname)) continue;
    const p = u.pathname.replace(/\/$/, '') || '/';
    if (!seen.has(p)) { seen.add(p); queue.push(p); if (queue.length >= MAX) break; }
  }
}
await probe.context().close();
for (const width of [375, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('cg_cookies', 'essential'); } catch {} });
  const page = await ctx.newPage();
  for (const u of queue) {
    const r = await page.goto(BASE + u, { waitUntil: 'load', timeout: 60000 }).catch(() => null);
    if (!r || r.status() >= 400) continue; // a missing page is another check's business
    await page.waitForTimeout(400); looked++;
    const m = await page.evaluate(measure);
    if (m.wide > 1 || m.moved > 0) fails.push(`${u} at ${width}: ${m.wide} px wider than the window${m.moved ? ', scrolls sideways' : ''}: ${m.parts.join('; ') || 'no single part found'}`);
  }
  await ctx.close();
}
await browser.close();
console.log(`page-width: ${looked} page looks (${queue.length} pages x 375 and 1440), ${fails.length} problem(s)`);
for (const f of fails) console.log(`  ${f}`);
process.exit(fails.length ? 1 : 0);
