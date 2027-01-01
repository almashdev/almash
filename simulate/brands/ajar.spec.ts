// The simulation of Ajar: runs inside the brand's own browser test stack (run.sh puts it there).
import { test } from '@playwright/test';
import { signInAs, signInInvestor, signInRole, signInStaff, state } from './helpers';

test('simulate', async ({ browser }) => {
  test.setTimeout(0); const { simulate } = await import(`${process.env.SIM_DIR}/tool.mjs`); const { STAFF, everyone } = await import(`${process.env.SIM_DIR}/people.mjs`);
  const ACCOUNT = '^/(account|host|list)(/|$)'; const S = state(); const mine = (w: never) => ({ start: '/account', within: ACCOUNT, signIn: (_: unknown, c: never) => signInAs(c, w) });
  await everyone({
    visitor: { within: '^(?!/(account|staff|admin|investor)(/|$)).', pages: 160 }, renter: mine(S.renter as never), lister: mine(S.lister as never), newcomer: mine(S.fresh as never),
    admin: { start: '/staff', within: STAFF, signIn: (p: never) => signInStaff(p) },
    ...Object.fromEntries((['support', 'trust_safety', 'finance', 'marketing'] as const).map((r) => [r, { start: '/staff', within: STAFF, signIn: (_: unknown, c: never) => signInRole(c, r) }])),
    investor: { start: '/investor', within: '^/investor(/|$)', signIn: (_: unknown, c: never) => signInInvestor(c) }
  }, { browser, site: S.base, name: 'ajar', simulate });
});
