// Opens every hub page as every role at 375 and 1440 px (REQ-116). Start rig.mjs first.
//   node --experimental-strip-types scripts/e2e/crawl.mjs [folder for the pictures] [role,role]
// HUB_E2E_WIDTHS=320,430,767 opens them at other widths.
// Fails (exit 1) on: a server error, a console error, sideways scroll, clipped text, a small tap target on a phone, a serious axe
// issue, a dead link inside the hub, or a page a role may not open that opens.
import { mkdirSync } from 'node:fs';
import { BASE, ROLES, chromium, inspect, signIn, watch } from './lib.mjs';

const SHOTS = process.argv[2] ?? ''; const only = process.argv[3]?.split(',');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
export const PAGES = ['/today', '/inbox', '/inbox?tab=work', '/waiting', '/waiting?kind=lead', '/unanswered', '/search', '/search?q=quote', '/todos', '/todos?status=done', '/leads', '/leads?who=none', '/leads?who=cold', '/week', '/week?week=this', '/todos?assignee=me', '/search?q=1001', '/visitors', '/phone', '/phone?channel=call', '/orders', '/orders?group=active',
  '/money', '/money?range=week', '/money?range=month', '/money?business=zillions', '/people', '/people?q=avery', '/growth', '/growth?view=promos', '/growth?view=posts', '/growth?view=log', '/growth?view=people', '/reports', '/activity', '/whats-new',
  '/admin', '/admin/zillions', '/admin/zillions/staff_read/work_board', '/admin/zillions/admin_read/settings', '/hiring', '/agents', '/meeting', '/preferences', '/welcome', '/bug-reports', '/alerts', '/alerts?show=cleared',
  '/staff', '/businesses', '/cards', '/reply-channels', '/audit', '/no-access', ...(process.env.HUB_E2E_PAGES ?? '').split(',').filter(Boolean)];
const OWNER_ONLY = ['/staff', '/businesses', '/cards', '/reply-channels', '/audit'];
const browser = await chromium.launch(); let problems = 0, opened = 0;
const say = (who, w, path, what) => { problems++; console.log(`${who} ${w} ${path}: ${what}`); };

for (const who of ROLES.filter((r) => !only || only.includes(r))) for (const w of (process.env.HUB_E2E_WIDTHS ?? '1440,375').split(',').map(Number)) {
  const { ctx, page } = await signIn(browser, who, w); const eyes = watch(page); const links = new Set();
  const threads = await page.goto('/phone').then(() => page.locator('table a').first().getAttribute('href', { timeout: 1500 })).catch(() => null);
  const person = await page.goto('/people?q=avery').then(() => page.locator('.h-list a').first().getAttribute('href', { timeout: 1500 })).catch(() => null);
  eyes.take();
  for (const path of [...PAGES, threads, person].filter(Boolean)) {
    const r = await page.goto(path, { waitUntil: 'load' }); await page.waitForFunction(() => !document.querySelector('main [aria-busy=true]'), null, { timeout: 15_000 }).catch(() => say(who, w, path, 'still loading after 15 s')); await page.waitForTimeout(150); opened++;
    const landed = new URL(page.url()).pathname, base = path.split('?')[0];
    const allowed = who === 'owner' || !OWNER_ONLY.includes(base);
    if (allowed && landed !== base) say(who, w, path, `went to ${landed}`);
    if (!allowed) { if (landed === base) say(who, w, path, 'OPENS and must not'); eyes.take(); continue; }
    const expected404 = r.status() === 404 && base.startsWith('/admin/zillions') && who !== 'owner' && who !== 'admin';
    if (r.status() >= 400 && !expected404) say(who, w, path, `status ${r.status()}`);
    for (const x of eyes.take()) if (!(expected404 && /404/.test(x))) say(who, w, path, x);
    if (expected404) continue;
    for (const x of await inspect(page, w)) say(who, w, path, x);
    for (const h of await page.$$eval('main a[href^="/"], header a[href^="/"]', (a) => a.map((x) => x.getAttribute('href')))) links.add(h);
    if (SHOTS && (who === 'owner' || (who === 'sales' && ['/today', '/leads', '/inbox'].includes(path)))) await page.screenshot({ path: `${SHOTS}/${who}-${w}-${path.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 60)}.png`, fullPage: true });
  }
  if (w === 1440) for (const h of links) { if (/^\/api\//.test(h)) continue; const x = await ctx.request.get(BASE + h.split('#')[0], { maxRedirects: 0 }); if (x.status() >= 400) say(who, w, h, `dead link ${x.status()}`); }
  await ctx.close();
}
await browser.close();
console.log(`${opened} page openings, ${problems} problems`);
process.exit(problems ? 1 : 0);
