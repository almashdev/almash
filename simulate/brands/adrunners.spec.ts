// The simulation of AdRunners. The brand's own tests of an advertiser run first, so there is data to look at.
import { test, type Page } from '@playwright/test';
import { clearVisitorLimit, emailLink, sql, staffSignIn } from './helpers';

test('simulate', async ({ browser }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, asked, everyone, investor } = await import(`${process.env.SIM_DIR}/people.mjs`);
  const email = sql(`select to_address from app.notification_outbox where code = 'account_sign_in_link' order by created_at desc limit 1`) || sql(`select to_address from app.notification_outbox where code = 'account_confirm_email' order by created_at desc limit 1`);
  const customer = async (page: Page) => {
    clearVisitorLimit(); await page.goto('/sign-in'); await page.getByRole('button', { name: 'Email me a link' }).click(); await page.getByLabel('Email address').fill(email); await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await page.getByRole('status').filter({ hasText: /on its way/i }).waitFor(); await page.goto(emailLink(email, 'account_sign_in_link')); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(/\/account/);
  };
  // a distributor has no account: the link in their email opens their routes and their statement. The one with the most drops, from the brand's test of a route
  const distributor = () => {
    const id = sql(`select d.id from app.distributor d where d.status = 'active' order by (select count(*) from app.distributor_drop x where x.distributor_id = d.id) desc, d.created_at desc limit 1`) || sql(`insert into app.distributor (name, email, rate_per_1000_cents) values ('Sim Distributor', 'sim-distributor@example.test', 7000) returning id`);
    const token = sql(`select app.distributor_key_new('${id}')`); return { start: `/my-routes/${token}`, also: [`/my-statement/${token}`], within: '^/(my-routes|my-statement)(/|$)' };
  };
  await everyone({
    ...(asked('distributor') ? { distributor: distributor() } : {}),
    visitor: { within: '^(?!/(account|staff|admin|investor)(/|$)).', pages: 160 }, customer: { start: '/account', within: '^/(account|my-partner)(/|$)', signIn: customer },
    ...Object.fromEntries((['admin', 'sales', 'operations', 'finance'] as const).map((r) => [r, { start: '/staff', within: STAFF, signIn: (p: Page) => staffSignIn(p, r) }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site: process.env.E2E_BASE_URL!, name: 'adrunners', simulate });
});
