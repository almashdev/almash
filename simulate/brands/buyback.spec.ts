// The simulation of BuyBack. The brand's own tests of a sale and the desk run first, so there is data to look at.
import { execFileSync } from 'node:child_process';
import { test } from '@playwright/test';
import { newsRead, sellerWithSale, staffCookie } from './helpers';

const sql = (q: string): string => execFileSync('psql', ['-X', '-Atq', process.env.SMOKE_PGURL!, '-c', q], { encoding: 'utf8' }).trim();
test('simulate', async ({ browser }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone, investor, withCookies } = await import(`${process.env.SIM_DIR}/people.mjs`); const site = process.env.E2E_BASE_URL!;
  const staff = async (r: 'admin' | 'sales' | 'intake' | 'finance') => { const c = await staffCookie(r); await newsRead(r); return [r, { start: '/staff', within: STAFF, signIn: withCookies(site, [c]) }]; };
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor)(/|$)).', pages: 160 }, seller: { start: '/account', within: '^/(account|sale|my)(/|$)', signIn: withCookies(site, [(await sellerWithSale()).cookie]) },
    ...Object.fromEntries([await staff('admin'), await staff('sales'), await staff('intake'), await staff('finance')]), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site, name: 'buyback', simulate });
});
