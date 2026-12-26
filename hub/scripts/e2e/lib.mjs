// Shared pieces of the hub's browser tests: Playwright from the machine (no new dependency in the hub), sign-in as a role
// with its authenticator code, and the light checks every page gets.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { codeAt } from '../../src/lib/auth/totp.ts';

const req = createRequire(import.meta.url);
const from = (m) => { for (const p of [process.env.HUB_E2E_MODULES, process.cwd(), execSync('npm root -g').toString().trim()].filter(Boolean)) { try { return req(req.resolve(m, { paths: [p] })); } catch { /* the next place */ } } throw new Error(`${m} is not installed (set HUB_E2E_MODULES to a folder that has it)`); };
export const { chromium } = from('playwright');
export const axeSource = from('axe-core').source;
export const BASE = `http://127.0.0.1:${process.env.HUB_E2E_PORT ?? 3103}`;
export const CONTROL = `http://127.0.0.1:${process.env.HUB_E2E_CONTROL ?? 3299}`;
export const TMP = process.env.HUB_E2E_TMP ?? '/tmp/hub-e2e';
export const accounts = JSON.parse(readFileSync(`${TMP}/accounts.json`, 'utf8'));
export const control = async (path, body) => (await fetch(`${CONTROL}${path}`, { method: 'POST', body })).json();
export const sql = (q) => control('/sql', q);
export const WIDTHS = { 375: { width: 375, height: 812 }, 1440: { width: 1440, height: 900 } };
export const ROLES = ['owner', 'admin', 'sales', 'service', 'finance', 'field', 'nobody'];

export async function signIn(browser, who, width = 1440) {
  await control('/reset-limits');
  const a = accounts[who];
  const ctx = await browser.newContext({ viewport: WIDTHS[width] ?? { width, height: 812 }, hasTouch: width < 768, isMobile: width < 768, baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto('/sign-in');
  await page.fill('#email', a.email); await page.fill('#password', a.password); await page.click('button[type=submit]');
  await page.waitForURL(/second-factor/);
  await page.fill('#code', a.code ?? codeAt(a.secret)); await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'));
  return { ctx, page };
}

/** What a page is judged on besides its picture: sideways scroll, clipped text, small tap targets, serious axe issues. */
export async function inspect(page, width) {
  const found = await page.evaluate((w) => {
    const out = [];
    const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && c.display !== 'none' && e.checkVisibility(); };
    const name = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? `.${e.className.split(' ')[0]}` : ''} "${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 1) out.push(`page scrolls sideways by ${de.scrollWidth - de.clientWidth}px`);
    for (const e of document.querySelectorAll('main *')) {
      if (!vis(e)) continue;
      const r = e.getBoundingClientRect(), c = getComputedStyle(e);
      if (r.right > innerWidth + 1 && !e.closest('.h-scroll, .h-nav, .h-filters, .h-tabs')) { out.push(`runs off screen: ${name(e)}`); break; }
      if (['hidden', 'clip'].includes(c.overflowX) && e.scrollWidth > e.clientWidth + 2 && c.textOverflow !== 'ellipsis' && !e.closest('.vh, .sr-only, svg')) out.push(`clipped: ${name(e)}`);
    }
    for (const e of document.querySelectorAll('main .h-card, main .h-tile, main td, main dd, main dialog[open]')) if (vis(e) && e.scrollWidth > e.clientWidth + 2) { out.push(`content wider than its box: ${name(e)}`); break; }
    // a word broken over two lines: a column or a button too narrow for its text
    const walk = document.createTreeWalker(de.querySelector('main') ?? de, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(), left = 4000; n && left > 0; n = walk.nextNode()) {
      if (!n.data.trim() || !vis(n.parentElement) || n.parentElement.closest('.vh, .mono')) continue;
      const m = [...n.data.matchAll(/[A-Za-z]{2,14}/g)].slice(0, 12); left -= m.length;
      const cut = m.find((x) => { range.setStart(n, x.index); range.setEnd(n, x.index + x[0].length); return new Set([...range.getClientRects()].map((b) => Math.round(b.top))).size > 1; });
      if (cut) { out.push(`word broken over two lines: "${cut[0]}" in ${name(n.parentElement)}`); break; }
    }
    if (w < 768) for (const e of document.querySelectorAll('button, a.btn, .h-nav a, .h-tabs a, .h-filters a, select, input:not([type=hidden]):not([type=checkbox])')) {
      if (vis(e) && !e.closest('.vh')) { const r = e.getBoundingClientRect(); if (r.height < 43.5) out.push(`small tap target ${Math.round(r.height)}px: ${name(e)}`); }
    }
    const main = document.querySelector('main'); if (!main || main.innerText.trim().length < 20) out.push('blank page');
    if (document.querySelectorAll('h1').length !== 1) out.push(`${document.querySelectorAll('h1').length} h1`);
    if (/undefined|\[object Object\]|NaN|Invalid Date/.test(main?.innerText ?? '')) out.push(`broken value: ${/.{0,30}(undefined|\[object Object\]|NaN|Invalid Date).{0,20}/.exec(main.innerText)?.[0]}`);
    if (/\u2014|\u2013/.test(main?.innerText ?? '')) out.push('a long dash in the copy');
    return [...new Set(out)];
  }, width);
  await page.evaluate(axeSource);
  const axe = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `axe ${v.id}: ${v.nodes.length} (${v.nodes[0].target.join(' ')})`));
  return [...found, ...axe];
}

/** Console errors, page errors, failed requests and 4xx/5xx answers, collected while a page is used. */
export function watch(page) {
  const bad = [];
  page.on('console', (m) => { if (m.type() === 'error') bad.push(`console: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => bad.push(`page error: ${e.message.slice(0, 200)}`));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) bad.push(`failed request: ${r.url()} ${r.failure()?.errorText}`); });
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(BASE)) bad.push(`${r.status()} ${r.url().replace(BASE, '')}`); });
  return { take: () => bad.splice(0) };
}

/** Calls the portal's one server action directly, the way a person with a script would: any name, any payload, this
 *  person's session. The action's id is learnt from a real button press once. */
let actionId = null;
export async function learnAction(page) {
  if (actionId) return actionId;
  const seen = page.waitForRequest((r) => !!r.headers()['next-action'] && /alerts\.seen/.test(r.postData() ?? ''));
  await page.goto('/alerts'); await page.getByRole('button', { name: 'Mark all seen' }).click();
  return (actionId = (await seen).headers()['next-action']);
}
export async function actAs(ctx, action, payload) {
  const r = await ctx.request.post(`${BASE}/alerts`, { headers: { 'next-action': actionId, accept: 'text/x-component', origin: BASE, 'content-type': 'text/plain;charset=UTF-8' }, data: JSON.stringify([action, payload]) });
  const line = (await r.text()).split('\n').map((l) => /^[0-9a-f]+:(\{"ok".*\})$/.exec(l)?.[1]).find(Boolean);
  return line ? JSON.parse(line) : { ok: false, message: `no answer (${r.status()})` };
}
