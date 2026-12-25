#!/usr/bin/env node
// What's new and Report a bug fit a phone (kit REQ-055, the owner: "on mobile, there's a bunch of things that don't show up
// properly, like the what's new and report a bug thing. The text is just going off on the sides.").
// Opens a signed-in portal page at 360 and 1440, checks both buttons are there, opens each dialog and fails when the page
// or any part of the dialog reaches past the window. The brand's e2e passes a staff session cookie.
//   BASE_URL=http://localhost:3000 PORTAL_COOKIE='name=value; other=value' node node_modules/@almash/kit/bin/portal-widgets-width.mjs [--page /staff]
import fs from 'node:fs';
import { chromium } from '@playwright/test'; // the brand's own e2e dependency

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/opt/pw-browsers')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/pw-browsers';
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const PAGE = arg('--page', '/staff');
const cookies = (process.env.PORTAL_COOKIE ?? '').split(';').map((c) => c.trim()).filter(Boolean).map((c) => {
  const i = c.indexOf('='); const name = c.slice(0, i), value = c.slice(i + 1);
  // Chromium refuses a __Host- or __Secure- cookie given by url: give domain, path and secure instead
  return /^__(Host|Secure)-/.test(name)
    ? { name, value, domain: new URL(BASE).hostname, path: '/', secure: true }
    : { name, value, url: BASE };
});

/** The page and the open dialog stay inside the window; returns the parts that do not. */
function measure(sel) {
  const W = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth - W > 1) out.push(`page is ${document.documentElement.scrollWidth - W} px wider than the window`);
  const root = sel ? document.querySelector(sel) : null;
  if (sel && !root) return ['dialog did not open'];
  for (const e of root ? [root, ...root.querySelectorAll('*')] : []) {
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(); if (r.width === 0) continue;
    if (r.right > W + 1 || r.left < -1) out.push(`${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.split(/\s+/)[0] : ''} (${Math.round(Math.max(r.right - W, -r.left))} px off)`);
    if (out.length >= 5) break;
  }
  return out;
}

/** Close What's new as a person does: its button works only after the notes were scrolled to the end (REQ-122). */
async function dismissNews(page) {
  await page.locator('[data-testid="whats-new-body"]').evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await page.locator('[data-testid="whats-new-dismiss"]').click();
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const fails = [];
for (const width of [360, 1440]) {
  const ctx = await browser.newContext({ viewport: { width, height: 760 }, reducedMotion: 'reduce' });
  if (cookies.length) await ctx.addCookies(cookies);
  const page = await ctx.newPage();
  const r = await page.goto(BASE + PAGE, { waitUntil: 'load', timeout: 60000 }).catch(() => null);
  if (!r || r.status() >= 400) { fails.push(`${PAGE} at ${width}: answered ${r ? r.status() : 'nothing'}`); await ctx.close(); continue; }
  await page.waitForTimeout(400);
  // the What's new dialog may open by itself once; close it so both buttons can be pressed
  if (await page.locator('[data-testid="whats-new"][open]').count()) await dismissNews(page);
  for (const [label, button, dialog, close] of [
    ["What's new", '[data-testid="whats-new-link"]', '[data-testid="whats-new"][open]', dismissNews],
    ['Report a bug', '[data-testid="bug-report-open"], [data-testid="bug-report-float"]', '[data-testid="bug-report-dialog"][open]', null]
  ]) {
    const b = page.locator(button).filter({ visible: true }).first();
    if (!(await b.count())) {
      // on a phone the button may sit in the menu: open it once and look again
      const menu = page.getByRole('button', { name: /menu/i }).first();
      if (await menu.count()) { await menu.click().catch(() => {}); await page.waitForTimeout(300); }
    }
    const b2 = page.locator(button).filter({ visible: true }).first();
    if (!(await b2.count())) { fails.push(`${PAGE} at ${width}: no ${label} button`); continue; }
    await b2.click();
    await page.waitForTimeout(300);
    const m = await page.evaluate(measure, dialog);
    if (m.length) fails.push(`${PAGE} at ${width}, ${label}: ${m.join('; ')}`);
    if (close) await close(page).catch(() => {}); else await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
  await ctx.close();
}
await browser.close();
console.log(`portal-widgets-width: ${PAGE} at 360 and 1440, ${fails.length} problem(s)`);
for (const f of fails) console.log(`  ${f}`);
process.exit(fails.length ? 1 : 0);
