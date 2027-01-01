// The simulation of CleanGuys. The brand's own tests of a client, a crew and the staff run first, so there is data to look at.
import { createHash, randomBytes } from 'node:crypto';
import { test, type Page } from '@playwright/test';
import { signInAs, signInClient, sql } from './helpers';

test('simulate', async ({ browser, baseURL }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone, investor } = await import(`${process.env.SIM_DIR}/people.mjs`);
  const client = sql(`select customer_email from public.cleanguys_jobs where customer_email like '%@example.test' group by 1 order by count(*) desc limit 1`); const crew = sql(`select owner_email from public.cleanguys_fleets where owner_email like '%@example.test' order by created_at desc limit 1`);
  const sub = async (page: Page) => { // a company with a portal: the browser test of its whole job ran just before, and left one with real work
    const fleet = sql(`select f.id from public.cleanguys_fleets f join app.sub_session s on s.fleet_id = f.id where f.status = 'active' order by s.expires_at desc limit 1`); const token = `sim${randomBytes(24).toString('hex')}`.slice(0, 48);
    sql(`insert into app.sub_session (token_sha256, fleet_id, expires_at) values ('${createHash('sha256').update(token).digest('hex')}', '${fleet}', now() + interval '1 day')`); await page.context().addCookies([{ name: 'cg_sub', value: token, url: baseURL! }]);
  };
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor|fleet|subcontractor)(/|$)).', pages: 160 }, client: { start: '/account', within: '^/account(/|$)', signIn: (p: Page) => signInClient(p, client) }, crew: { start: '/fleet', within: '^/fleet(/|$)', signIn: (p: Page) => signInClient(p, crew) }, subcontractor: { start: '/subcontractor', within: '^/subcontractor(/|$)', signIn: sub },
    ...Object.fromEntries((['admin', 'sales', 'dispatch', 'finance'] as const).map((r) => [r, { start: '/staff', within: STAFF, signIn: async (p: Page) => { await signInAs(p, r); await p.removeLocatorHandler(p.getByTestId('whats-new')); } }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(sql) }
  }, { browser, site: baseURL!, name: 'cleanguys', simulate });
});
