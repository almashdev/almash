// The simulation of TokenRocket. The brand's own tests of a client and the apps run first, so there is data to look at.
import { execFileSync } from 'node:child_process';
import { test, type Page } from '@playwright/test';
import { freshVisitor, signIn } from './helpers.ts';

const sql = (q: string): string => execFileSync('psql', [process.env.DATABASE_URL!, '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' }).trim();
test('simulate', async ({ browser, baseURL }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone, investor } = await import(`${process.env.SIM_DIR}/people.mjs`);
  const email = sql(`select c.email from app.client c join app.project p on p.client_id = c.id where c.email like '%@example.test' order by p.created_at desc limit 1`);
  const client = async (page: Page) => {
    freshVisitor(); await page.goto('/account/sign-in'); await page.getByLabel('Email address').fill(email); await page.getByRole('button', { name: 'Email me a sign-in link' }).click(); await page.getByText('a sign-in link is on its way').waitFor();
    await page.goto(`/account/verify?t=${sql(`select data ->> 'token' from app.email_job where code = 'client_sign_in_link' and to_address = '${email}' order by created_at desc limit 1`)}`); await page.getByRole('button', { name: 'Sign in now' }).click(); await page.waitForURL((u) => !u.pathname.includes('verify'));
  };
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor)(/|$)).', pages: 160 }, client: { start: '/account', within: '^/account(/|$)', signIn: client },
    ...Object.fromEntries((['admin', 'sales', 'delivery', 'finance'] as const).map((r) => [r, { start: '/staff', within: STAFF, signIn: (p: Page) => signIn(p, r) }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site: baseURL!, name: 'tokenrocket', simulate });
});
