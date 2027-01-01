// The simulation of Zillions. The brand's own tests of a customer, a print shop and the staff run first, so there is data to look at.
import { execFileSync } from 'node:child_process';
import { test, type Page } from '@playwright/test';
import { ROLES, signInAs } from './helpers';

const sql = (q: string): string => execFileSync('psql', ['-X', '-Atq', `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`, '-c', q], { encoding: 'utf8' }).trim();
test('simulate', async ({ browser, baseURL }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone, investor } = await import(`${process.env.SIM_DIR}/people.mjs`);
  let n = 1; const linkIn = (email: string, next: string) => async (page: Page) => {
    await page.request.post(`${baseURL}/api/account/signin`, { headers: { origin: baseURL!, 'sec-fetch-site': 'same-origin', 'x-real-ip': `203.0.113.${n++ % 250}` }, data: { email, next } });
    await page.goto(sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`));
    const go = page.locator('main form button[type=submit]').first(); if (/verify/.test(page.url()) && await go.isVisible().catch(() => false)) await go.click(); await page.waitForTimeout(1000);
  };
  const buyer = sql(`select c.email from zil.orders o join zil.customers c on c.id = o.customer_id where c.email like '%@example.test' order by o.created_at desc limit 1`);
  const shop = sql(`select to_address from app.notification_outbox where to_address like '%@example.test' and html like '%/shop%' order by created_at desc limit 1`);
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor|shop)(/|$)).', pages: 160 },
    customer: { start: '/account/orders', within: '^/(account|order|review|sign)(/|$)', signIn: linkIn(buyer, '/account/orders') }, shop: { start: '/shop', within: '^/shop(/|$)', signIn: linkIn(shop, '/shop') },
    ...Object.fromEntries(ROLES.map((r) => [r, { start: '/staff', within: STAFF, signIn: (p: Page) => signInAs(p, r) }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site: baseURL!, name: 'zillions', simulate });
});
