// The simulation of AdRunners. The brand's own tests of an advertiser run first, so there is data to look at.
import { test, type Page } from '@playwright/test';
import { clearVisitorLimit, emailLink, sql, staffSignIn } from './helpers';

test('simulate', async ({ browser }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone, investor } = await import(`${process.env.SIM_DIR}/people.mjs`);
  const email = sql(`select to_address from app.notification_outbox where code = 'account_sign_in_link' order by created_at desc limit 1`) || sql(`select to_address from app.notification_outbox where code = 'account_confirm_email' order by created_at desc limit 1`);
  const customer = async (page: Page) => {
    clearVisitorLimit(); await page.goto('/sign-in'); await page.getByRole('button', { name: 'Email me a link' }).click(); await page.getByLabel('Email address').fill(email); await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await page.getByRole('status').filter({ hasText: /on its way/i }).waitFor(); await page.goto(emailLink(email, 'account_sign_in_link')); await page.getByRole('button', { name: 'Continue' }).click(); await page.waitForURL(/\/account/);
  };
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor)(/|$)).', pages: 160 }, customer: { start: '/account', within: '^/(account|my-partner)(/|$)', signIn: customer },
    ...Object.fromEntries((['admin', 'sales', 'operations', 'finance'] as const).map((r) => [r, { start: '/staff', within: STAFF, signIn: (p: Page) => staffSignIn(p, r) }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site: process.env.E2E_BASE_URL!, name: 'adrunners', simulate });
});
