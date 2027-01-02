// The simulation of BuyBack. The brand's own tests of a sale and the desk run first, so there is data to look at.
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { test, type BrowserContext, type Page } from '@playwright/test';
import { newsRead, sellerWithSale, staffCookie } from './helpers';

const sql = (q: string): string => execFileSync('psql', ['-X', '-Atq', process.env.SMOKE_PGURL!, '-c', q], { encoding: 'utf8' }).trim();
/** Account cookies for one seller, a new one at every sign-in: a new password on one size signs the other size out. */
const signInSeller = (site: string, seller: string, as: (site: string, list: string[]) => (p: Page, x: BrowserContext) => Promise<void>) => (p: Page, x: BrowserContext) => {
  const raw = randomBytes(32).toString('base64url'); sql(`select app.seller_session_open('${seller}', '${createHash('sha256').update(raw).digest('hex')}', 'sim')`); return as(site, [`bb_seller=${raw}`])(p, x);
};
/** A business seller: a company's enquiry that Sales made into a bulk offer (the app's own steps, as the Sales person), */
const businessWithOffer = (): { seller: string; token: string } => {
  const staff = sql(`select id from app.staff where email like 'e2e-sales-%' order by email desc limit 1`); const email = 'sim-business@example.test';
  const door = (name: string, p: object) => sql(`select app.door('${staff}', 'aal2', 'staff_do', '${name}', '${JSON.stringify(p)}') ->> 'id'`);
  const lead = sql(`select app.lead_capture('${JSON.stringify({ kind: 'bulk', name: 'Pat Office', email, company: 'Example Dental Group', dedupe_key: 'sim-business', device: { device_count: '11 to 25', device_types: 'iPhones' } })}') ->> 'id'`);
  sql(`update app.device_price set set_on = current_date where active`);
  const id = door('bulk_deal_create', { lead_id: lead }); door('bulk_lines_import', { id, text: 'iPhone 13,128GB,Good,12' }); door('offer_send', { id });
  const seller = sql(`insert into app.seller (email, name) values ('${email}', 'Pat Office') returning id`); sql(`update app.sale set seller_id = '${seller}' where id = '${id}'`);
  return { seller, token: sql(`select token from app.sale where id = '${id}'`) };
};

test('simulate', async ({ browser }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, asked, everyone, investor, withCookies } = await import(`${process.env.SIM_DIR}/people.mjs`); const site = process.env.E2E_BASE_URL!;
  const staff = async (r: 'admin' | 'sales' | 'intake' | 'finance') => { const c = await staffCookie(r); await newsRead(r); return [r, { start: '/staff', within: STAFF, signIn: withCookies(site, [c]) }]; };
  const desks = Object.fromEntries([await staff('admin'), await staff('sales'), await staff('intake'), await staff('finance')]);
  const business = () => { const b = businessWithOffer(); return { start: '/account', also: [`/sale/${b.token}`], within: '^/(account|sale|my-request)(/|$)', signIn: signInSeller(site, b.seller, withCookies) }; };
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor)(/|$)).', pages: 160 }, seller: { start: '/account', within: '^/(account|sale|my)(/|$)', signIn: signInSeller(site, sql(`select seller_id from app.sale where id = '${(await sellerWithSale()).saleId}'`), withCookies) },
    ...(asked('business') ? { business: business() } : {}), ...desks, investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site, name: 'buyback', simulate });
});
