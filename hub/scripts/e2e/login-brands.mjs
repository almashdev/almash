// One Almash login, tried for real (REQ-114): the built hub and the real production builds of the brands, in a browser.
// A made-up customer signs in once with the emailed code and opens every brand; one whose account is closed is refused on each,
// and one whose Almash login is stopped on their page in the hub is refused on all until it is allowed again.
// The code is read from the throwaway hub's own outbox. Never do that on the live hub.
//   HUB_E2E_PG_PORT=55462 AWS_SES_REGION=test-1 AWS_SES_ACCESS_KEY_ID=x AWS_SES_SECRET_ACCESS_KEY=x node --experimental-strip-types scripts/e2e/rig.mjs
//   HUB_E2E_PG_PORT=55462 node --experimental-strip-types scripts/e2e/login-brands.mjs zillions=<checkout> cleanguys=<checkout> ajar=<checkout> boook=<checkout>
// Each checkout is built (npm run build). Needs psql and openssl. The brands answer on https://<slug>.example.test through a
// small TLS front door, as behind Caddy, so the __Host- cookies and the host checks are the real ones. CleanGuys keeps its
// sign-ins in an auth service: its own stand-in (tests/tools/fake-supabase.mjs) plays that part.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { BASE, TMP, chromium, control, signIn, sql as hubSql } from './lib.mjs';

const PG_PORT = process.env.HUB_E2E_PG_PORT ?? '54403', PG = `postgres://postgres@127.0.0.1:${PG_PORT}`, FRONT = 3643, AUTH = 3694;
const keys = JSON.parse(readFileSync(`${TMP}/to-hub.json`, 'utf8')), work = mkdtempSync('/tmp/login-brands-');
const psql = (db, ...a) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', `${PG}/${db}`, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const long = (w) => `local-only-${w}-`.repeat(4);
const fresh = (db) => { psql('postgres', '-c', `drop database if exists ${db} with (force)`); psql('postgres', '-c', `create database ${db}`); };
const site = (slug) => `https://${slug}.example.test`;
const hubEnv = (slug, id, secret) => ({ HUB_PUBLIC_URL: BASE, HUB_INTERNAL_URL: BASE, HUB_ISSUER: BASE, [id]: keys[slug].id, [secret]: keys[slug].secret });

// What differs per brand: its database, its settings, its pages, and how an account of it is made (boook: needed) and closed.
const BRANDS = {
  zillions: { signIn: '/account/login', account: '/account/orders', refused: 'closed',
    db: (dir) => execFileSync('bash', ['scripts/migrate.sh'], { cwd: dir, stdio: 'ignore', env: { ...process.env, ZIL_PGURL: `${PG}/postgres`, ZIL_DB: 'login_zillions', ZIL_RESET: '1' } }),
    env: () => ({ DATABASE_URL: `postgres://zil_app@127.0.0.1:${PG_PORT}/login_zillions`, SITE_ORIGIN: site('zillions'), ROOT_DOMAIN: 'zillions.example.test', VISITOR_SALT: 'x', EMAIL_FAKE: '1', TEXTS_FAKE: '1', PAYMENTS_FAKE: '1', INDEXNOW_FAKE: '1', GSC_FAKE: '1', LOCAL_FILES_DIR: join(work, 'zillions-files'), ...hubEnv('zillions', 'HUB_CALL_KEY_ID', 'HUB_CALL_SECRET') }),
    who: (e) => psql('login_zillions', '-c', `select count(*) from zil.customer_sessions s join zil.customers c on c.id = s.customer_id where c.email = '${e}'`) === '1',
    close: (e) => psql('login_zillions', '-c', `insert into zil.customers (email, deleted_at) values ('${e}', now())`) },
  cleanguys: { signIn: '/account/login', account: '/account/invoices', refused: 'closed',
    db: (dir) => { fresh('login_cleanguys'); psql('login_cleanguys', '-f', join(dir, 'db/tests/shim/00_supabase_shim.sql')); execFileSync('bash', ['-c', `for f in db/migrations/[0-9]*.sql; do psql -X -q -v ON_ERROR_STOP=1 -1 "${PG}/login_cleanguys" -f "$f"; done`], { cwd: dir, stdio: 'ignore' });
      kids.push(spawn('node', ['tests/tools/fake-supabase.mjs'], { cwd: dir, stdio: 'ignore', env: { ...process.env, FAKE_SUPABASE_PORT: String(AUTH), SUPABASE_SERVICE_ROLE_KEY: 'local-service' } })); },
    env: () => ({ DATABASE_URL: `postgres://cg_app@127.0.0.1:${PG_PORT}/login_cleanguys`, SITE_ORIGIN: site('cleanguys'), RATE_SALT: 'x', NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${AUTH}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-anon', SUPABASE_SERVICE_ROLE_KEY: 'local-service', EMAIL_PROVIDER: 'fake', PAYMENTS_PROVIDER: 'fake', ALLOW_HEADLESS: '1', ...hubEnv('cleanguys', 'HUB_KEY_ID', 'HUB_KEY_SECRET') }),
    close: (e) => fetch(`http://127.0.0.1:${AUTH}/__user`, { method: 'POST', body: JSON.stringify({ email: e, banned: true }) }) },
  // the account is made by somebody else first, with a password, for an address they never proved: the password goes
  ajar: { signIn: '/sign-in', account: '/account', refused: 'closed',
    db: (dir) => { fresh('login_ajar'); execFileSync('bash', ['scripts/migrate.sh'], { cwd: dir, stdio: 'ignore', env: { ...process.env, DATABASE_URL: `${PG}/login_ajar` } }); psql('login_ajar', '-c', `do $$ begin if not exists (select 1 from pg_roles where rolname = 'ajar_app_e2e') then create role ajar_app_e2e login in role service_role; end if; end $$`); },
    env: () => ({ DATABASE_URL: `postgres://ajar_app_e2e@127.0.0.1:${PG_PORT}/login_ajar`, APP_URL: site('ajar'), VISITOR_SALT: 'x', STORAGE_DIR: join(work, 'ajar-files'), ...hubEnv('ajar', 'BIZ_TO_HUB_KEY_ID', 'BIZ_TO_HUB_KEY_SECRET') }),
    make: (e) => psql('login_ajar', '-c', `select app.account_register('${e}', 'Made Up', 'planted-password')`),
    who: (e) => psql('login_ajar', '-c', `select count(*) from app.account_session s join app.account a on a.id = s.account_id where a.email = '${e}' and a.password_hash is null and a.email_verified_at is not null`) === '1',
    close: (e) => { BRANDS.ajar.make(e); psql('login_ajar', '-c', `select app.account_suspend(id, 'made-up reason') from app.account where email = '${e}'`); } },
  boook: { signIn: '/account/sign-in', account: '/account', refused: 'no_account',
    db: (dir) => execFileSync('bash', ['scripts/db-reset.sh', 'login_boook'], { cwd: dir, stdio: 'ignore', env: { ...process.env, PGHOST: '127.0.0.1', PGPORT: PG_PORT, PGUSER: 'postgres' } }),
    env: () => ({ DATABASE_URL: `postgres://boook_app@127.0.0.1:${PG_PORT}/login_boook`, DATA_BACKEND: 'postgres', APP_URL: site('boook'), VISITOR_SALT: 'x', PAYMENTS_PROVIDER: 'fake', ...hubEnv('boook', 'HUB_KEY_ID', 'HUB_KEY_SECRET') }),
    make: (e) => psql('login_boook', '-c', `insert into app.customer (name, email) values ('Made Up', '${e}')`),
    who: (e) => psql('login_boook', '-c', `select count(*) from app.customer_session s join app.customer c on c.id = s.customer_id where c.email = '${e}' and c.email_verified`) === '1',
    close: (e) => psql('login_boook', '-c', `insert into app.customer (name, email, deleted_at) values ('Made Up', '${e}', now())`) }
};

const kids = []; let bad = 0, checks = 0;
const check = (name, ok, more = '') => { checks++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !more ? '' : `: ${more}`}`); };
const one = async (q) => { const r = await hubSql(q); if (r.error) throw new Error(r.error); return r[0]?.v; };
const wait = async (what, f) => { for (let i = 0; i < 240; i++) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`${what} did not come`); };
const want = process.argv.slice(2).map((a, i) => { const [slug, dir] = a.split('='); if (!BRANDS[slug] || !dir) throw new Error(`not a brand and its checkout: ${a}`); return { slug, dir, port: 3601 + i, ...BRANDS[slug] }; });
if (want.length < 2) throw new Error('name two brands or more: slug=checkout');

// the switch as the migrations set it (the rig makes its businesses after the migrations ran)
await hubSql(`update hub.business set customer_login = false where customer_login`);
for (const f of ['0038_customer_login_ajar', '0060_customer_login_more']) await hubSql(readFileSync(new URL(`../../db/migrations/${f}.sql`, import.meta.url), 'utf8').match(/^update hub\.business set customer_login[^;]*/m)[0]);
const on = async () => (await hubSql(`select slug from hub.business where customer_login order by slug`)).map((b) => b.slug).join();
check('the migrations switch on Ajar, CleanGuys and Zillions, and nobody else', (await on()) === 'ajar,cleanguys,zillions', await on());
for (const b of want) await hubSql(`update hub.business set customer_login = true where slug = '${b.slug}'`);

let front, browser;
try {
  for (const b of want) {
    b.db(b.dir);
    const app = join(work, b.slug); mkdirSync(app); cpSync(join(b.dir, '.next/standalone'), app, { recursive: true }); cpSync(join(b.dir, '.next/static'), join(app, '.next/static'), { recursive: true }); cpSync(join(b.dir, 'public'), join(app, 'public'), { recursive: true });
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'production', APP_ENV: 'test', PORT: String(b.port), HOSTNAME: '127.0.0.1', SESSION_SECRET: long('session'), TICK_SECRET: long('tick'), INTERNAL_KEY_ID: 'hub-to-x', INTERNAL_KEY_SECRET: long('internal'), ...b.env() };
    kids.push(spawn('node', ['server.js'], { cwd: app, env, stdio: process.env.SHOW ? 'inherit' : 'ignore' }));
    await wait(`${b.slug} on port ${b.port}`, async () => (await fetch(`http://127.0.0.1:${b.port}/api/health`)).ok);
  }
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=example.test', '-keyout', join(work, 'k.pem'), '-out', join(work, 'c.pem')], { stdio: 'ignore' });
  front = createServer({ key: readFileSync(join(work, 'k.pem')), cert: readFileSync(join(work, 'c.pem')) }, (req, res) => {
    const b = want.find((x) => `${x.slug}.example.test` === req.headers.host); if (!b) { res.writeHead(404).end(); return; }
    req.pipe(request({ host: '127.0.0.1', port: b.port, path: req.url, method: req.method, headers: { ...req.headers, 'x-forwarded-host': req.headers.host, 'x-forwarded-proto': 'https', 'x-real-ip': '203.0.113.7' } }, (r) => { res.writeHead(r.statusCode, r.rawHeaders); r.pipe(res); }).on('error', () => res.writeHead(502).end()));
  }).listen(FRONT, '127.0.0.1');
  const here = '.example.test,127.0.0.1,localhost';   // these answer on this machine: not through a proxy that is set
  browser = await chromium.launch({ env: { ...process.env, NO_PROXY: here, no_proxy: here }, args: [`--host-resolver-rules=MAP *.example.test:443 127.0.0.1:${FRONT}`] });
  const open = async () => { await control('/reset-limits'); const p = await (await browser.newContext({ ignoreHTTPSErrors: true, locale: 'en-CA', viewport: { width: 375, height: 812 }, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' })).newPage(); p.setDefaultTimeout(20_000); return p; };
  const press = async (p, b) => { await p.goto(`${site(b.slug)}${b.signIn}?next=${b.account}`); await p.getByTestId('almash-sign-in').click(); };
  const code = async (p, email) => { await p.fill('#email', email); await p.getByRole('button', { name: 'Email me a code' }).click(); await p.locator('#code').waitFor();
    await p.fill('#code', await wait('the code', () => one(`select substring(subject from '^[0-9]{8}') as v from hub.email_outbox where to_email = '${email}' and category = 'customer' and status <> 'suppressed' order by created_at desc limit 1`))); await p.getByRole('button', { name: 'Sign in' }).click(); };
  const agree = async (p) => { const b = p.getByRole('button', { name: /^Continue to / }); await b.waitFor(); await b.click(); };
  const mails = (email) => one(`select count(*)::int as v from hub.email_outbox where to_email = '${email}' and category = 'customer'`);
  const signedIn = async (p, b) => { await p.goto(site(b.slug) + b.account); return new URL(p.url()).pathname === b.account; };

  // 1. one sign-in, every brand
  const ann = `ann-${Date.now()}@example.test`, p = await open();
  for (const [i, b] of want.entries()) {
    await b.make?.(ann);
    check(`${b.slug}: signed out, its account asks for a sign-in`, !(await signedIn(p, b)));
    await press(p, b); if (i === 0) await code(p, ann); await agree(p);
    await p.waitForURL((u) => u.host === `${b.slug}.example.test` && u.pathname === b.account); await p.waitForLoadState();
    if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `${b.slug}-open.png`) });
    check(`${b.slug}: the account is open${i ? ' without a new code' : ''}`, (await signedIn(p, b)) && (await mails(ann)) === 1, `${p.url()}, ${await mails(ann)} codes`);
    if (b.who) check(`${b.slug}: it is the account of that address, with one session`, b.who(ann));
  }
  // 2. the way back a second time asks nothing at all
  const again = want[0]; await p.context().clearCookies({ domain: `${again.slug}.example.test` });
  check(`${again.slug}: signed out of the brand only`, !(await signedIn(p, again)));
  await press(p, again); await p.waitForURL((u) => u.host === `${again.slug}.example.test` && u.pathname === again.account); check(`${again.slug}: one press opens it again`, (await mails(ann)) === 1);
  // 3. a closed or suspended account is refused on each, with no session
  const cat = `cat-${Date.now()}@example.test`, q = await open();
  for (const [i, b] of want.entries()) {
    await b.close(cat); await press(q, b); if (i === 0) await code(q, cat); await agree(q);
    await q.waitForURL((u) => u.host === `${b.slug}.example.test` && u.pathname === b.signIn && u.searchParams.get('almash') !== null); const why = new URL(q.url()).searchParams.get('almash');
    if (process.env.SHOTS) await q.screenshot({ path: join(process.env.SHOTS, `${b.slug}-refused.png`) });
    check(`${b.slug}: a closed account is refused in words (${why})`, why === b.refused && (await q.getByRole('status').first().innerText()).length > 20, why);
    check(`${b.slug}: and nobody is signed in`, !(await signedIn(q, b)));
  }
  // 4. stopped on the customer's page in the hub: refused on every brand, in words that tell a stranger nothing; then allowed again
  const person = await one(`with p as (insert into hub.person (display_name) values ('Ann Made Up') returning id), k as (insert into hub.person_key (person_id, kind, value_norm, verified) select id, 'email', '${ann}', true from p), l as (insert into hub.person_link (person_id, business, customer_id, linked_by) select id, 'zillions', 'ann-e2e', 'new' from p) select id as v from p`);
  const staffBrowser = await chromium.launch(), { page: desk } = await signIn(staffBrowser, 'owner');
  const press2 = async (label, reason) => { await desk.goto(`/people?id=${person}`); const card = desk.getByTestId('almash-login'); await card.getByRole('button', { name: label }).click(); const d = desk.locator('dialog[open]'); await d.locator('textarea').fill(reason); await d.getByRole('button', { name: label }).click(); await d.waitFor({ state: 'detached' }); await card.getByText(label === 'Allow it again' ? 'Allowed' : reason).waitFor(); if (process.env.SHOTS) await desk.screenshot({ path: join(process.env.SHOTS, `hub-${label.split(' ')[0].toLowerCase()}.png`), fullPage: true }); };
  await press2('Stop this Almash login', 'made-up reason');
  const sent = () => one(`select count(*)::int as v from hub.email_outbox where to_email = '${ann}' and category = 'customer' and status <> 'suppressed'`), before = await sent();
  for (const b of want) {
    await p.context().clearCookies({ domain: `${b.slug}.example.test` }); await control('/reset-limits'); await press(p, b);
    await p.locator('#email').waitFor(); check(`${b.slug}: stopped, the hub asks for a sign-in again`, new URL(p.url()).pathname === '/id/sign-in', p.url());
    if (b === want[0]) { const said = async (page, e) => { await page.fill('#email', e); await page.getByRole('button', { name: 'Email me a code' }).click(); await page.locator('#code').waitFor(); return (await page.locator('main').innerText()).replaceAll(e, 'X').replace(/\d+ seconds?/g, 'N'); };
      const other = await open(); await other.goto(p.url()); const mine = await said(p, ann), theirs = await said(other, `zoe-${Date.now()}@example.test`);
      check('asking for a code reads the same as for a stranger', mine === theirs, `${mine} / ${theirs}`); check('and no code is sent', (await sent()) === before, `${before}, ${await sent()}`); await p.context().clearCookies({ domain: new URL(BASE).hostname }); }
    check(`${b.slug}: stopped, its account does not open`, !(await signedIn(p, b)));
  }
  await press2('Allow it again', 'made-up, sorted out');
  for (const [i, b] of want.entries()) {
    await control('/reset-limits'); await press(p, b); if (i === 0) await code(p, ann);
    await p.waitForURL((u) => u.host === `${b.slug}.example.test` && u.pathname === b.account); check(`${b.slug}: allowed again, the account opens`, await signedIn(p, b));
  }
  await staffBrowser.close();
  // 5. switched off in the hub: refused at once, for somebody the brand knows
  const off = want.at(-1); await p.context().clearCookies({ domain: `${off.slug}.example.test` }); await hubSql(`update hub.business set customer_login = false where slug = '${off.slug}'`);
  await p.goto(`${site(off.slug)}/account/almash/start`); await p.waitForURL((u) => u.searchParams.get('almash') === 'switched_off'); check(`${off.slug}: switched off in the hub, it opens nothing`, !(await signedIn(p, off)));
} catch (e) { bad++; console.log(`FAIL stopped: ${e.message}`); }
await browser?.close(); front?.close(); for (const k of kids) k.kill();
console.log(`${checks} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
