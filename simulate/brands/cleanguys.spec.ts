// The simulation of CleanGuys. The brand's own tests of a client, a crew and the staff run first, so there is data to look at.
import { test, type Page } from '@playwright/test';
import { signInAs, signInClient, sql } from './helpers';

test('simulate', async ({ browser, baseURL }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone, investor } = await import(`${process.env.SIM_DIR}/people.mjs`);
  const client = sql(`select customer_email from public.cleanguys_jobs where customer_email like '%@example.test' group by 1 order by count(*) desc limit 1`); const crew = sql(`select owner_email from public.cleanguys_fleets where owner_email like '%@example.test' order by created_at desc limit 1`);
  const sub = async (page: Page) => { // a company signs in with the link of its own page
    const email = sql(`select email from app.subcontractor where status = 'active' and email like '%@example.test' order by created_at desc limit 1`); await page.goto('/subcontractor/sign-in'); await page.locator('input[type=email]').first().fill(email); await page.locator('main form button[type=submit], main form button').first().click(); await page.waitForTimeout(1500);
    const row = sql(`select row_to_json(o)::text from app.notification_outbox o where to_address = '${email}' order by created_at desc limit 1`); const link = /\/subcontractor\/[^"'\s\\<]*[?&/][A-Za-z0-9_=-]{20,}/.exec(row)?.[0]; if (link) { await page.goto(link); const go = page.locator('main form button').first(); if (await go.isVisible().catch(() => false)) await go.click(); await page.waitForTimeout(1000); }
  };
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor|fleet|subcontractor)(/|$)).', pages: 160 }, client: { start: '/account', within: '^/account(/|$)', signIn: (p: Page) => signInClient(p, client) }, crew: { start: '/fleet', within: '^/fleet(/|$)', signIn: (p: Page) => signInClient(p, crew) }, subcontractor: { start: '/subcontractor', within: '^/subcontractor(/|$)', signIn: sub },
    ...Object.fromEntries((['admin', 'sales', 'dispatch', 'finance'] as const).map((r) => [r, { start: '/staff', within: STAFF, signIn: (p: Page) => signInAs(p, r) }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site: baseURL!, name: 'cleanguys', simulate });
});
