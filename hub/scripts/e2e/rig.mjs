// Starts everything the hub's browser tests need: a throwaway Postgres (scripts/test-db.sh pattern), every migration,
// staff for every role, the eight fake businesses and the built hub. Then it waits (Ctrl C stops it all).
//   npm run build && node --experimental-strip-types scripts/e2e/rig.mjs          hub on :3103, Postgres on :54403, control on :3299
// The control port (tests only): GET /log, /state; POST /mode?biz=zillions&to=down ; POST /reset-limits.
// Accounts: <role>@example.test, password "correct horse battery"; the TOTP secrets are in $HUB_E2E_TMP/accounts.json.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync, chownSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { seal } from '../../src/lib/crypto/enc.ts';
import { hashPassword } from '../../src/lib/auth/password.ts';
import { newSecret } from '../../src/lib/auth/totp.ts';
import { BRANDS, FIRST_PORT, startFakes } from './fake-businesses.mjs';

const HUB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TMP = process.env.HUB_E2E_TMP ?? '/tmp/hub-e2e';
const PG_PORT = Number(process.env.HUB_E2E_PG_PORT ?? 54403), WEB = Number(process.env.HUB_E2E_PORT ?? 3103), CONTROL = Number(process.env.HUB_E2E_CONTROL ?? 3299);
const PASSWORD = 'correct horse battery';
const bin = (n) => { const v = readdirSync('/usr/lib/postgresql').sort().at(-1); return `/usr/lib/postgresql/${v}/bin/${n}`; };
const root = process.getuid?.() === 0;
const pg = (cmd, args) => (root ? execFileSync('runuser', ['-u', 'postgres', '--', bin(cmd), ...args], { stdio: 'ignore' }) : execFileSync(bin(cmd), args, { stdio: 'ignore' }));
const DATA = join(TMP, 'pg');
if (existsSync(join(DATA, 'postmaster.pid'))) try { pg('pg_ctl', ['-D', DATA, '-m', 'immediate', 'stop']); } catch { /* it was not running */ }
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
if (root) { const id = Number(execFileSync('id', ['-u', 'postgres']).toString()); chownSync(TMP, id, id); chmodSync(TMP, 0o755); }
pg('initdb', ['-D', DATA, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
pg('pg_ctl', ['-D', DATA, '-l', join(TMP, 'pg.log'), '-w', '-o', `-k ${TMP} -p ${PG_PORT} -c listen_addresses=127.0.0.1 -c timezone=UTC -c fsync=off`, 'start']);
const url = (db, user = 'postgres') => `postgres://${user}@127.0.0.1:${PG_PORT}/${db}`;
let sql = postgres(url('postgres'), { max: 1, onnotice: () => {} });
await sql.unsafe('create role hub_owner nologin; create role hub_migrator login in role hub_owner; create role hub_app login; create role hub_backup login;');
await sql.unsafe('create database hub owner hub_owner'); await sql.end();
sql = postgres(url('hub'), { max: 1, onnotice: () => {} });
await sql.unsafe(`revoke all on schema public from public; grant usage on schema public to hub_app, hub_backup; grant connect on database hub to hub_app; alter role hub_app set statement_timeout = '15s'`);
for (const e of readFileSync(join(HUB, 'db/extensions.txt'), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean)) await sql.unsafe(`create extension if not exists "${e}" schema public`);
for (const f of readdirSync(join(HUB, 'db/migrations')).filter((x) => /^\d{4}_.*\.sql$/.test(x)).sort()) {
  const one = postgres(url('hub'), { max: 1, onnotice: () => {} });   // a session each, as psql runs them (pg_temp helpers)
  await one.begin(async (t) => { await t.unsafe('set local role hub_owner'); await t.unsafe(readFileSync(join(HUB, 'db/migrations', f), 'utf8')); });
  await one.end();
  await sql`insert into app.schema_migrations (number, name, sha256, applied_by) values (${Number(f.slice(0, 4))}, ${f.replace('.sql', '')}, ${'0'.repeat(64)}, 'e2e')`;
}

// the businesses, their keys, and staff for every role
const KEY = randomBytes(32); const keys = {}, toHub = {};   // toHub: each business's own key to the hub, for a real brand build (login-brands.mjs)
const role = (r, l, a = false, f = []) => ({ role: r, label: l, is_admin: a, functions: f });
const ROLES = [role('admin', 'Admin', true), role('sales', 'Sales'), role('service', 'Service', false, ['phones', 'chat']), role('finance', 'Finance', false, ['refunds']), role('field', 'Field'), role('staff', 'Staff'), role('demo_reviewer', 'Demo reviewer')];
for (const [i, [slug, name]] of BRANDS.entries()) {
  await sql`insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status, sort) values (${slug}, ${name}, ${`http://127.0.0.1:${FIRST_PORT + i}`}, ${`https://${slug}.example.test`}, ${`https://${slug}.example.test/staff/sso/callback`}, ${slug === 'almash' ? 'setup' : 'live'}, ${i + 1})
    on conflict (slug) do update set internal_url = excluded.internal_url, public_url = excluded.public_url, sso_redirect = excluded.sso_redirect`;
  await sql`select app.sync_meta(${slug}, ${sql.json({ roles: ROLES })})`;
  const id = `hub-to-${slug}-t`, secret = randomBytes(32).toString('base64'); keys[slug] = { [id]: secret };
  await sql`insert into hub.service_key (key_id, business, direction, secret_enc) values (${id}, ${slug}, 'hub_to_biz', ${seal(KEY, Buffer.from(secret), `service-key:${id}`)})`;
  const back = `${slug}-to-hub-t`, own = randomBytes(32).toString('base64'); toHub[slug] = { id: back, secret: own };
  await sql`insert into hub.service_key (key_id, business, direction, secret_enc) values (${back}, ${slug}, 'biz_to_hub', ${seal(KEY, Buffer.from(own), `service-key:${back}`)})`;
}
writeFileSync(join(TMP, 'to-hub.json'), JSON.stringify(toHub));
const all = BRANDS.map((b) => b[0]);
const PEOPLE = {
  owner: ['Olive Owner', [], []], admin: ['Adam Admin', ['zillions', 'cleanguys'], 'admin'], sales: ['Sam Sales', all, 'sales'], service: ['Sasha Service', ['cleanguys', 'zillions', 'boook'], 'service'],
  finance: ['Fiona Finance', all, 'finance'], field: ['Felix Field', ['cleanguys'], 'field'], nobody: ['Nia Norole', [], []]
};
const accounts = {}; const hash = await hashPassword(PASSWORD);
for (const [k, [name, biz, r]] of Object.entries(PEOPLE)) {
  const secret = newSecret(); const [s] = await sql`insert into hub.staff (email, name, password_hash, status, is_owner, totp_confirmed_at, password_set_at) values (${`${k}@example.test`}, ${name}, ${hash}, 'active', ${k === 'owner'}, now(), now()) returning id`;
  await sql`update hub.staff set totp_secret_enc = ${seal(KEY, secret, `totp:${s.id}`)} where id = ${s.id}`;
  for (const b of biz) await sql`insert into hub.membership (staff_id, business, role) values (${s.id}, ${b}, ${r})`;
  accounts[k] = { id: s.id, email: `${k}@example.test`, password: PASSWORD, secret };
}
await sql`select app._demo_provision('demo@example.test', 'Demo Reviewer', ${hash}, 14, 'zillions')`; await sql`select app._demo_switch(true)`;
accounts.demo = { email: 'demo@example.test', password: PASSWORD, code: '246810' };
// somebody invited who has not signed in yet: the first sign-in with its authenticator set-up is tested too
await sql`insert into hub.staff (email, name, password_hash, password_set_at) values ('newbie@example.test', 'Nell Newbie', ${hash}, now())`;
await sql`insert into hub.membership (staff_id, business, role) select id, 'boook', 'service' from hub.staff where email = 'newbie@example.test'`;
accounts.newbie = { email: 'newbie@example.test', password: PASSWORD };
// the shared line with a few threads, applicants, a tech update, and two weeks of counts
const at = (min) => new Date(Date.now() - min * 60_000).toISOString();
await sql`select app.comms_line_save(${accounts.owner.id}, 'main', '+15550100001', 'Almash main line')`;
const ev = [['t1', 'text', 'in', '+15550100000', 55, { body: 'Hi, is my order ready? I can pick it up today after five.', status: 'received' }], ['t2', 'text', 'in', '+15550101000', 700, { body: 'Can you send the price for ten?', status: 'received' }],
  ['c1', 'call', 'in', '+15550199123', 90, { status: 'missed' }], ['c2', 'call', 'in', '+15550102000', 1500, { status: 'ended', duration: 240, summary: ['Asked about a booking for Saturday'], next_steps: ['Send the address'] }], ['t3', 'text', 'out', '+15550102000', 1400, { body: 'Thank you for calling. Sam', status: 'delivered' }]];
for (const [id, channel, direction, number, min, x] of ev) await sql`select app.comms_record('+15550100001', ${sql.json({ ext_id: id, channel, direction, number, at: at(min), text_length: x.body?.length ?? null, ...x })})`;
for (const [i, st] of ['applied', 'applied', 'screen', 'interview', 'offer', 'declined'].entries()) await sql`insert into hub.hire_candidate (business, role, name, email, source, stage, created_at) values (${i % 2 ? 'cleanguys' : 'zillions'}, 'sales', ${`Applicant ${i + 1} Example`}, ${`applicant${i + 1}@example.test`}, 'careers', ${st}, ${at(300 + i * 900)})`;
await sql`insert into hub.tech_update (title, summary, business) values ('Faster pages', 'Every list opens in under a second.', null)`;
for (const [slug] of BRANDS) for (let d = 1; d < 15; d++) await sql`insert into hub.count_day (business, metric, day, value) values (${slug}, 'open_leads', app._today() - ${d}::int, ${20 - d}), (${slug}, 'open_orders', app._today() - ${d}::int, ${8 + (d % 4)})`;
writeFileSync(join(TMP, 'accounts.json'), JSON.stringify(accounts, null, 1));

const fakes = await startFakes({ keys });
const SA = join(HUB, '.next/standalone/hub'); cpSync(join(HUB, '.next/static'), join(SA, '.next/static'), { recursive: true }); cpSync(join(HUB, 'public'), join(SA, 'public'), { recursive: true });
// the server's street tile list (infra/lib/tiles.sh), as it is before the first build: the bundled map is drawn
mkdirSync(join(SA, 'public/live-map/tiles'), { recursive: true }); writeFileSync(join(SA, 'public/live-map/tiles/status.json'), '{"ontario":null,"world":null}');
const web = spawn('node', ['server.js'], { cwd: SA, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NODE_ENV: 'production', PORT: String(WEB), HOSTNAME: '127.0.0.1', DATABASE_URL: url('hub', 'hub_app'), HUB_ISSUER: `http://127.0.0.1:${WEB}`,
  HUB_COOKIE_SECRET: 'e2e-cookie-secret-not-real', HUB_IP_SALT: 'e2e-ip-salt-not-real', HUB_KEY_ENC: KEY.toString('base64'), HUB_DEV_INSECURE_COOKIE: '1', HUB_DEMO_2FA_CODE: '246810' } });
const lines = []; for (const s of [web.stdout, web.stderr]) s.on('data', (d) => { lines.push(String(d)); writeFileSync(join(TMP, 'web.log'), lines.join('')); });
const control = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let out = { ok: true };
  if (u.pathname === '/log') out = fakes.log; else if (u.pathname === '/web-log') out = lines.join('').split('\n');
  else if (u.pathname === '/mode') fakes.setMode(u.searchParams.get('biz') ?? '*', u.searchParams.get('to') ?? 'ok');
  else if (u.pathname === '/reset-limits') { await sql`delete from app.rate_limit_hits`; await sql`update hub.staff set totp_last_step = null, failed_count = 0, locked_until = null`; }
  else if (u.pathname === '/sql') { let b = ''; for await (const c of req) b += c; try { out = await sql.unsafe(b); } catch (e) { out = { error: e.message }; } }
  res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
}).listen(CONTROL, '127.0.0.1');
const stop = async () => { control.close(); web.kill(); await fakes.stop().catch(() => {}); await sql.end({ timeout: 1 }).catch(() => {}); try { pg('pg_ctl', ['-D', DATA, '-m', 'immediate', 'stop']); } catch { /* already down */ } process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://127.0.0.1:${WEB}/api/health`)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 500)); }
console.log(`ready: http://127.0.0.1:${WEB} (accounts in ${TMP}/accounts.json)`);
