#!/usr/bin/env node
// Floating parts never overlap (kit REQ-087, the owner, Dec 7: "the discount game popup and chat popup overlap in a lot of
// the almash builds"). Opens the home page and any --urls at 375 and 1440 and fails when:
//   - two visible fixed parts (a chat launcher, a game badge, a help card) overlap each other,
//   - the chat is not at the bottom right or the game not at the bottom left (data-ak-kind="chat" | "game"),
//   - a modal covers the window (a game popup) and a part outside it is drawn over it (a launcher on top of the modal).
// Cookie bars are exempt (they leave on a tap). --open names a selector to click first (the button that opens a game or
// the chat), --wait is how many seconds a late popup may take (default 6). Run it against the built site in each brand's CI.
//   BASE_URL=http://localhost:3000 npx almash-float-overlap [--urls /,/contact] [--open '[data-ak-float] button'] [--wait 6]
import fs from 'node:fs';
import { chromium } from '@playwright/test'; // the brand's own e2e dependency

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const URLS = ['/', ...(arg('--urls', '') ?? '').split(',').filter(Boolean)];
const OPEN = (arg('--open', '') ?? '').split('||').map((s) => s.trim()).filter(Boolean);
const WAIT = Number(arg('--wait', '6')) * 1000;
// --skip is how many seconds of page time to fast-forward (the fake clock runs every popup timer at once, so a game
// that shows after 25 s or after a long dwell is seen without waiting). --local key=value,key=value seeds localStorage.
const SKIP = Number(arg('--skip', '120')) * 1000;
const LOCAL = (arg('--local', '') ?? '').split(',').filter(Boolean).map((kv) => kv.split('='));

/** Problems on the page as it stands now. */
function measure() {
  const W = innerWidth, H = innerHeight, bad = [];
  const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${String(e.getAttribute('class') ?? '').trim() ? '.' + String(e.getAttribute('class')).trim().split(/\s+/).slice(0, 2).join('.') : ''}${e.dataset?.testid ? `[${e.dataset.testid}]` : ''}`;
  const exempt = (e) => e.closest('[aria-label="Cookie notice"], [aria-label="Cookie choices"], [aria-hidden="true"], #__next-build-watcher, nextjs-portal');
  const fixed = [...document.querySelectorAll('body *')].filter((e) => {
    const cs = getComputedStyle(e); if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || cs.pointerEvents === 'none' || exempt(e)) return false;
    return !(e.parentElement && getComputedStyle(e.parentElement).position === 'fixed'); // the outermost fixed box of a part
  });
  const box = (e) => e.getBoundingClientRect();
  // a modal backdrop: a window-sized fixed box that is, or holds, a dialog (a full-screen fixed hero or page background is not one)
  const isModal = (e) => e.matches('[data-ak-modal], [role="dialog"], [aria-modal="true"]') || !!e.querySelector('[data-ak-modal], [role="dialog"][aria-modal="true"], [aria-modal="true"]');
  const big = (e) => { const r = box(e); return r.width * r.height >= W * H * 0.85; };
  const backdrops = fixed.filter((e) => big(e) && isModal(e));
  const parts = fixed.filter((e) => !backdrops.includes(e) && !big(e));
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = box(parts[i]), b = box(parts[j]);
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) {
      if (backdrops.some((d) => d.contains(parts[i]) || d.contains(parts[j]))) continue; // inside one modal: its own layout
      if (parts[i].contains(parts[j]) || parts[j].contains(parts[i])) continue;
      bad.push(`overlap: ${name(parts[i])} and ${name(parts[j])}`);
    }
  }
  for (const d of backdrops) for (const p of parts) {
    if (d.contains(p) || p.contains(d)) continue;
    const r = box(p); const x = Math.min(W - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(H - 1, Math.max(0, r.top + r.height / 2));
    const top = document.elementFromPoint(x, y);
    if (top && p.contains(top)) bad.push(`drawn over the modal: ${name(p)} on ${name(d)}`);
  }
  // REQ-091: the chat is bottom right, the discount game bottom left (a card that fills a phone is exempt)
  for (const e of document.querySelectorAll('[data-ak-kind]')) {
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8) continue;
    const kind = e.getAttribute('data-ak-kind'), mid = r.left + r.width / 2;
    if (kind === 'chat' && mid < W / 2) bad.push(`chat is not bottom right: ${name(e)}`);
    if (kind === 'game' && mid > W / 2 && r.width < W * 0.6) bad.push(`game is not bottom left: ${name(e)}`);
  }
  return bad;
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const fails = []; let looked = 0;
for (const width of [375, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
  // a person's browser, not an automated one: games and prompts hide themselves from navigator.webdriver
  await ctx.addInitScript(([kv]) => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); try { for (const [k, v] of kv) localStorage.setItem(k, v); } catch {} }, [LOCAL]);
  const page = await ctx.newPage();
  await page.clock.install();
  for (const u of URLS) {
    const r = await page.goto(BASE + u, { waitUntil: 'load', timeout: 60000 }).catch((e) => ({ status: () => String(e.message).slice(0, 80) }));
    if (r?.status?.() !== 200) { fails.push(`${u} at ${width}: answered ${r?.status?.()}`); continue; }
    // a popup may come late (a timer, a scroll): look at the page at 0, half and full wait, and after each --open click
    const steps = [0, WAIT / 2, WAIT / 2];
    for (const ms of steps) { await page.waitForTimeout(ms); looked++; for (const b of await page.evaluate(measure)) fails.push(`${u} at ${width}: ${b}`); }
    // then jump the page clock ahead in four steps and look after each (timers fire, scroll-free popups appear)
    for (let i = 1; i <= 4; i++) {
      await page.clock.fastForward(SKIP / 4).catch(() => {}); await page.waitForTimeout(600); looked++;
      for (const b of await page.evaluate(measure)) fails.push(`${u} at ${width} after ${(SKIP / 4000) * i} s: ${b}`);
    }
    for (const sel of OPEN) {
      const el = page.locator(sel).first();
      if (!(await el.isVisible().catch(() => false))) continue;
      await el.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(800); looked++;
      for (const b of await page.evaluate(measure)) fails.push(`${u} at ${width} after clicking ${sel}: ${b}`);
      await page.keyboard.press('Escape').catch(() => {});
    }
  }
  await ctx.close();
}
await browser.close();
console.log(`float-overlap: ${looked} looks at ${URLS.length} page(s) x 375 and 1440, ${fails.length} problem(s)`);
for (const f of [...new Set(fails)]) console.log(`  ${f}`);
process.exit(fails.length ? 1 : 0);
