// almash.ca on a test copy, for the simulation: the built site with the kit's fake hub, a few made-up messages and a signed-in
// Admin. Writes HOLD when it is ready and keeps running. run.sh puts it in site/scripts.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import postgres from 'postgres';
import { FakeHub } from '../../packages/kit/src/sso/fake-hub.ts';

const ROOT = path.join(import.meta.dirname, '..');
const PORT = 3111;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = process.env.SITE_PGURL ?? 'postgresql://postgres@127.0.0.1:55401/postgres';
const DB = ADMIN.replace(/\/[^/]*$/, '/almash_site_dev');
const KEY = { id: 'hub-to-almash-test', secret: 'test-secret-hub-to-almash-0123456789' };
const HUB_KEY = { id: 'almash-to-hub-test', secret: 'test-secret-almash-to-hub-0123456789' };
const OWNER = '00000000-0000-4000-8000-000000000001';


// ---------------------------------------------------------------- the fake hub
const hub = await FakeHub.create('hub-test-1', 'https://hub.almash.ca');
let nextAssertion: (() => Promise<string>) | null = null;
const ROLES = [
  { slug: 'operations-assistant', business: 'almash', business_name: 'Almash', title: 'Operations Assistant', summary: 'Supports the owner and answers customers for every Almash company on the shared line.',
    duties: ['Answer calls, texts and chats on the shared line', 'Handle bookings, orders and jobs', 'Dispatch field work', 'Keep records complete'], requirements: ['Prior experience', 'Good spoken English'],
    work_mode: 'remote', employment: 'Full time', hours: 'Ten hours a day', schedule: 'Six days a week', pay: null, applicant_countries: ['PH', 'CA'], brands: ['CleanGuys', 'Zillions'],
    process: ['Apply', 'AI video interview', 'Short interview', 'Hire'], posted_at: '2026-11-13T00:00:00Z', updated_at: '2026-11-13T00:00:00Z', sort: 10 },
  { slug: 'field-crew', business: 'cleanguys', business_name: 'CleanGuys', title: 'Field Crew', summary: 'Cleans windows, gutters and driveways for homes and shops around Toronto.',
    duties: ['Clean windows and gutters', 'Pressure wash driveways', 'Leave every site tidy'], requirements: ['A driving licence'], work_mode: 'in_person', employment: 'Part time', hours: 'Daytime shifts', schedule: 'Weekdays',
    pay: null, applicant_countries: ['CA'], brands: ['CleanGuys'], process: ['Apply', 'AI video interview', 'Short interview', 'Hire'], posted_at: '2026-11-13T00:00:00Z', updated_at: '2026-11-13T00:00:00Z', sort: 20 }
];
const hubServer = createServer(async (req, res) => {
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks).toString('utf8');
  const send = (status: number, data: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
  const env = (data: unknown) => send(200, { data, next_cursor: null, as_of: new Date().toISOString() });
  if (req.url === '/.well-known/jwks.json') return send(200, hub.jwks);
  if (req.url === '/api/careers/feed') return env({ roles: ROLES });
  if (req.method === 'POST' && req.headers['x-almash-key'] !== HUB_KEY.id) return send(401, { error: { code: 'unauthorized', message: 'no' } });
  if (req.url === '/internal/v1/sso/exchange') return nextAssertion ? env({ assertion: await nextAssertion() }) : send(403, { error: { code: 'invalid_code', message: 'no' } });
  if (req.url === '/internal/v1/sso/check') return env({ active: true });
  if (req.url === '/internal/v1/careers/apply') { return env({ id: 'cand-1', duplicate: false }); }
  send(404, { error: { code: 'not_found', message: 'no' } });
});
await new Promise<void>((r) => hubServer.listen(0, '127.0.0.1', r));
const hubUrl = `http://127.0.0.1:${(hubServer.address() as { port: number }).port}`;

// ---------------------------------------------------------------- the site
const standalone = path.join(ROOT, '.next/standalone/site');
if (!existsSync(path.join(standalone, 'server.js'))) { console.error('Build first: npm run build'); process.exit(2); }
cpSync(path.join(ROOT, '.next/static'), path.join(standalone, '.next/static'), { recursive: true });
cpSync(path.join(ROOT, 'public'), path.join(standalone, 'public'), { recursive: true });
const server = spawn('node', ['server.js'], { cwd: standalone, stdio: 'ignore', env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', NODE_ENV: 'production',
  DATABASE_URL: DB.replace('postgres@', 'alm_app@'), SITE_ORIGIN: BASE, SESSION_SECRET: 'smoke-session-secret-0123456789-abcdefghij', IP_SALT: 'smoke-ip-salt-0123456789', TICK_SECRET: 'smoke-t' + 'ick-sec' + 'ret-012' + '3456789',
  HUB_INTERNAL_URL: hubUrl, HUB_PUBLIC_URL: hubUrl, HUB_ISSUER: 'https://hub.almash.ca', INTERNAL_KEY_ID: KEY.id, INTERNAL_KEY_SECRET: KEY.secret, HUB_KEY_ID: HUB_KEY.id, HUB_KEY_SECRET: HUB_KEY.secret,
  NOTIFY_SECRET: 'smoke-n' + 'otify-s' + 'ecret-0' + '1234567' + '89', TURNSTILE_OPTIONAL: '1', EMAIL_FAKE: '1', SITE_TICK: 'off', AWS_SES_ACCESS_KEY_ID: '' } });
const sql = postgres(DB, { max: 2, onnotice: () => undefined });

const get = (p: string, init: RequestInit = {}) => fetch(BASE + p, { redirect: 'manual', ...init });
for (let i = 0; i < 80; i++) { try { await get('/healthz'); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
console.log('tick', (await fetch(`${BASE}/api/tick?all=1`, { method: 'POST', headers: { authorization: 'Bearer smoke-t' + 'ick-sec' + 'ret-012' + '3456789' } })).status);
const chat = await (await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'open', vid: '00000000-0000-4000-8000-0000000000aa', page: '/about', greet: true }) })).json() as { token: string };
await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'person', token: chat.token }) });
for (const [name, message, source] of [['Maya Lindqvist', 'Can you clean the windows of our two shops every month?', 'cleanguys'], ['Theo Okonkwo', 'We would like 80 shirts for a summer camp.', 'zillions'], ['Priya Castellan', 'How do I list my boat with you?', 'boook']])
  console.log('lead', (await fetch(`${BASE}/api/contact`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://cleanguys.ca' }, body: JSON.stringify({ name, message, source, email: name!.split(' ')[0]!.toLowerCase() + '@example.test' }) })).status);
const start = await get('/sso/start?next=/staff');
const to = new URL(start.headers.get('location')!);
nextAssertion = () => hub.assertion({ aud: 'almash', nonce: to.searchParams.get('nonce')!, staff: { id: OWNER, email: 'owner@example.test', name: 'Test Owner', role: 'admin', owner: true } });
const cb = await get(`/sso/callback?code=${'c'.repeat(40)}&state=${to.searchParams.get('state')}`, { headers: { cookie: (start.headers.get('set-cookie') ?? '').split(';')[0]! } });
const v = cb.headers.getSetCookie().find((c) => c.startsWith('__Host-almash_staff='))!.split(';')[0]!;
writeFileSync(process.env.HOLD!, JSON.stringify({ base: BASE, cookies: [{ name: '__Host-almash_staff', value: v.slice(v.indexOf('=') + 1), domain: '127.0.0.1', path: '/', expires: -1, httpOnly: true, secure: true, sameSite: 'Lax' }], origins: [] }));
await sql.end(); console.log('READY'); setInterval(() => undefined, 1e6);
