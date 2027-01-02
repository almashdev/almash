// The simulation of the builds whose test stack is a program that fills the site with data and then waits: Boook, PiggyBank,
// the hub and almash.ca. run.sh starts it; HOLD is the file it writes when it is ready.
import { execFileSync, execSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { createRequire } from 'node:module';
import { simulate } from '../tool.mjs'; import { STAFF, everyone, investor, withCookies } from '../people.mjs';
import { patient } from '../routes.mjs';
const req = createRequire(`${process.cwd()}/x.js`); const from = (m) => { for (const p of [process.cwd(), process.env.SIM_MODULES, execSync('npm root -g').toString().trim()].filter(Boolean)) { try { return req(req.resolve(m, { paths: [p] })); } catch { /* the next place */ } } return null; };
const { chromium } = from('@playwright/test') ?? from('playwright'); const name = process.argv[2]; const H = process.env.HOLD ? JSON.parse(readFileSync(process.env.HOLD, 'utf8')) : {}; const psql = (url) => (q) => execFileSync('psql', ['-X', '-Atq', url, '-c', q], { encoding: 'utf8', ...patient() }).trim();
const open = '^(?!/(account|staff|admin|investor|owner|crew)(/|$)).'; const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); let site = H.base; let people;
if (name === 'boook') {
  const c = H.cookies; people = { visitor: { within: open, pages: 160 }, guest: { start: '/account', within: '^/(account|stay|trip|offer)(/|$)', signIn: withCookies(site, [c.guest]) }, owner: { start: '/owner', within: '^/owner(/|$)', signIn: withCookies(site, [c.owner]) },
    ...Object.fromEntries(Object.entries(c).filter(([k]) => !/^(guest|owner)$/.test(k)).map(([k, v]) => [k, { start: '/staff', within: STAFF, signIn: withCookies(site, [v]) }])), investor: { start: '/investor', within: '^/investor(/|$)', signIn: investor(psql(`${process.env.PG}/${H.db}`)) } };
} else if (name === 'piggybank') {
  const sql = psql(H.db); const jar = Object.entries(H.staff).map(([k, v]) => `${k}=${v}`); const acct = (v) => ({ start: '/account', within: '^/account(/|$)', signIn: withCookies(site, [`pb_acct_dev=${v}`]) });
  people = { visitor: { within: open, pages: 160 }, cardholder: acct(H.cardholderWithMoney), newcomer: acct(H.cardholder), business: acct(H.business),
    ...Object.fromEntries(['super_admin', 'admin', 'support', 'growth'].map((r) => [r, { start: '/staff', within: STAFF, signIn: async (p, x) => { sql(`update pb.staff set role = '${r}' where email = 'owner@example.test'`); await withCookies(site, jar)(p, x); } }])),
    ...Object.fromEntries((H.outsiders ?? []).filter((o) => !/cardholder|business/i.test(o.who)).map((o) => [o.who.replace(/\W+/g, '-'), { start: o.paths[0], also: o.paths.slice(1), within: `^${o.paths[0].split('/').slice(0, 2).join('/')}(/|$)`, signIn: withCookies(site, o.cookies.map(([k, v]) => `${k}=${v}`)) }])) };
} else if (name === 'hub') {
  const lib = await import(`${process.cwd()}/scripts/e2e/lib.mjs`); site = lib.BASE; people = Object.fromEntries(['owner', 'admin', 'sales', 'service', 'finance', 'field', 'nobody'].map((r) => [r, { start: '/today', signIn: async (_p, ctx) => { const s = await lib.signIn(browser, r); const st = await s.ctx.storageState(); await s.ctx.close(); await ctx.addCookies(st.cookies); } }]));
} else if (name === 'almash') people = { visitor: { within: open, pages: 160 }, admin: { start: '/staff', within: STAFF, signIn: async (_p, ctx) => { await ctx.addCookies(H.cookies); } } };
await everyone(people, { browser, site, name, simulate, together: name === 'piggybank' && !/cardholder|visitor|^(support|growth)$/.test(process.env.SIM_WHO ?? '') ? 1 : 3 }); // its staff person changes role in the database: two roles at once would swap
await browser.close(); process.exit(0);
