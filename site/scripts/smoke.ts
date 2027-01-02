// The smoke run of the built site (the local stand-in for the CI smoke, contract, SEO and end-to-end steps):
//   scripts/db.sh dev && npm run build && npm run smoke
// It starts the standalone server on port 3101 against the dev database, with the kit's fake hub beside it, and checks
// the release's acceptance list: health and headers, the security fixes, the enquiry flow into the internal API, the
// relay, staff sign-in through the hub, the v1 contract, careers from the hub feed, the tick and the SEO audit.
import { spawn } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import postgres from 'postgres';
import { FakeHub } from '../../packages/kit/src/sso/fake-hub.ts';
import { runConformance } from '../../packages/kit/src/internal/conformance.ts';
import { signRequest } from '../../packages/kit/src/internal/sign.ts';
import { runAudit } from '../../packages/kit/src/seo/audit.ts';

const ROOT = path.join(import.meta.dirname, '..');
const PORT = 3101;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = process.env.SITE_PGURL ?? 'postgresql://postgres@127.0.0.1:55401/postgres';
const DB = ADMIN.replace(/\/[^/]*$/, '/almash_site_dev');
const KEY = { id: 'hub-to-almash-test', secret: 'test-secret-hub-to-almash-0123456789' };
const HUB_KEY = { id: 'almash-to-hub-test', secret: 'test-secret-almash-to-hub-0123456789' };
const OWNER = '00000000-0000-4000-8000-000000000001';

const LONG_DASH = new RegExp(`[${String.fromCharCode(0x2014, 0x2013)}]`);
const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
const check = (name: string, ok: boolean, detail?: string) => { results.push({ name, ok, detail: ok ? undefined : detail }); };

// ---------------------------------------------------------------- the fake hub
const hub = await FakeHub.create('hub-test-1', 'https://hub.almash.ca');
const applied: unknown[] = [];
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
  if (req.url === '/internal/v1/careers/apply') { applied.push(JSON.parse(body)); return env({ id: 'cand-1', duplicate: false }); }
  send(404, { error: { code: 'not_found', message: 'no' } });
});
await new Promise<void>((r) => hubServer.listen(0, '127.0.0.1', r));
const hubUrl = `http://127.0.0.1:${(hubServer.address() as { port: number }).port}`;

// ---------------------------------------------------------------- the site
const standalone = path.join(ROOT, '.next/standalone/site');
if (!existsSync(path.join(standalone, 'server.js'))) { console.error('Build first: npm run build'); process.exit(2); }
cpSync(path.join(ROOT, '.next/static'), path.join(standalone, '.next/static'), { recursive: true });
cpSync(path.join(ROOT, 'public'), path.join(standalone, 'public'), { recursive: true });
const server = spawn('node', ['server.js'], { cwd: standalone, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', NODE_ENV: 'production',
  DATABASE_URL: DB.replace('postgres@', 'alm_app@'), SITE_ORIGIN: BASE, SESSION_SECRET: 'smoke-session-secret-0123456789-abcdefghij', IP_SALT: 'smoke-ip-salt-0123456789', TICK_SECRET: 'smoke-t' + 'ick-sec' + 'ret-012' + '3456789',
  HUB_INTERNAL_URL: hubUrl, HUB_PUBLIC_URL: hubUrl, HUB_ISSUER: 'https://hub.almash.ca', INTERNAL_KEY_ID: KEY.id, INTERNAL_KEY_SECRET: KEY.secret, HUB_KEY_ID: HUB_KEY.id, HUB_KEY_SECRET: HUB_KEY.secret,
  NOTIFY_SECRET: 'smoke-n' + 'otify-s' + 'ecret-0' + '1234567' + '89', TURNSTILE_OPTIONAL: '1', EMAIL_FAKE: '1', SITE_TICK: 'off', AWS_SES_ACCESS_KEY_ID: '' } });
let log = '';
server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
const sql = postgres(DB, { max: 2, onnotice: () => undefined });
const stop = async (code: number) => { server.kill('SIGTERM'); hubServer.close(); await sql.end({ timeout: 2 }); process.exit(code); };

const get = (p: string, init: RequestInit = {}) => fetch(BASE + p, { redirect: 'manual', ...init });
const signed = async (method: string, p: string, o: { body?: unknown; actor?: string; idem?: string } = {}) => {
  const body = o.body === undefined ? '' : JSON.stringify(o.body);
  const headers: Record<string, string> = { ...signRequest({ keyId: KEY.id, secret: KEY.secret, method, pathAndQuery: p, body, actor: o.actor }), 'content-type': 'application/json' };
  if (o.idem) headers['idempotency-key'] = o.idem;
  const r = await fetch(BASE + p, { method, headers, body: body || undefined });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test code reads loosely shaped JSON
  return { status: r.status, json: (await r.json().catch(() => null)) as { data?: any; error?: { code: string } } | null };
};
/** Posts a server-action form the way a browser without scripts does: the hidden action fields plus ours. */
async function postForm(pagePath: string, fields: Record<string, string>): Promise<{ status: number; html: string }> {
  const html = await (await get(pagePath)).text();
  const form = /<form[^>]*>([\s\S]*?)<\/form>/.exec(html.slice(html.indexOf('class="form"') - 200))?.[1] ?? '';
  const fd = new FormData();
  for (const m of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) { const n = /name="([^"]*)"/.exec(m[0])?.[1], v = /value="([^"]*)"/.exec(m[0])?.[1] ?? ''; if (n) fd.set(n, v.replace(/&quot;/g, '"').replace(/&amp;/g, '&')); }
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  const r = await fetch(BASE + pagePath, { method: 'POST', body: fd, headers: { origin: BASE }, redirect: 'manual' });
  return { status: r.status, html: await r.text() };
}

try {
  for (let i = 0; i < 80; i++) { try { if ((await get('/api/health')).status === 200) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }

  // ---- health, headers, the schema marker
  const health = await (await get('/api/health')).json() as { ok: boolean; schema: string; db_schema: string };
  check('/api/health is ok and schema equals db_schema', health.ok && health.schema === health.db_schema, JSON.stringify(health));
  const home = await get('/');
  const homeHtml = await home.text();
  check('home answers 200 with x-almash-schema', home.status === 200 && home.headers.get('x-almash-schema') === health.schema);
  const csp = home.headers.get('content-security-policy') ?? '';
  check('home carries a nonce content security policy and no framing', /script-src 'self' 'nonce-/.test(csp) && /frame-ancestors 'none'/.test(csp) && home.headers.get('x-frame-options') === 'DENY', csp);
  check('every script tag on the home page carries the nonce', [...homeHtml.matchAll(/<script(?![^>]*application\/ld\+json)[^>]*>/g)].every((m) => /nonce=/.test(m[0])), 'a script tag has no nonce');
  check('no x-powered-by header', !home.headers.get('x-powered-by'));
  check('exactly one h1 on the home page', (homeHtml.match(/<h1[\s>]/g) ?? []).length === 1);
  check('the page has no long dash', !LONG_DASH.test(homeHtml));

  // ---- the security fixes of the existing site
  check('the open proxy is gone (/api/proxy is 404)', (await get('/api/proxy?url=https://example.test')).status === 404);
  check('the old password admin is gone (/admin/login is 404)', (await get('/admin/login')).status === 404);
  check('an old brand address redirects to the real brand page', (await get('/cleanguys')).headers.get('location')?.endsWith('/brands/cleanguys') === true);
  const cross = await fetch(`${BASE}/contact`, { method: 'POST', headers: { origin: 'https://evil.example.test', 'content-type': 'application/x-www-form-urlencoded' }, body: 'a=b', redirect: 'manual' });
  check('a form posted from another site is refused (403)', cross.status === 403, `got ${cross.status}`);
  { const r = await get('/staff'); check('/staff without a session goes to hub sign-in: a real 307 with its Location, never a streamed 200', r.status === 307 && r.headers.get('location')?.includes('/sso/start') === true, `${r.status} ${r.headers.get('location')}`); }
  // no soft 404s (docs/almash-port/design-rules-reels.md, HTTP status): a real 404 status, never a 200 not-found page
  for (const p of ['/no-such-page-here', '/brands/no-such-brand']) { const r = await get(p); check(`missing ${p} answers a real 404`, r.status === 404 && !/http-equiv="refresh"/.test(await r.text()), String(r.status)); }
  check('/staff answers noindex', (await get('/staff')).headers.get('x-robots-tag')?.includes('noindex') === true);
  check('/internal/v1/health unsigned is 401', (await get('/internal/v1/health')).status === 401);
  check('/api/notify without the secret is 401', (await fetch(`${BASE}/api/notify`, { method: 'POST', body: '{}' })).status === 401);
  check('/api/tick without the secret is 401', (await fetch(`${BASE}/api/tick`, { method: 'POST' })).status === 401);
  check('an unsubscribe link we did not sign is refused', (await fetch(`${BASE}/api/unsubscribe?t=abc.def`, { method: 'POST' })).status === 400);

  // ---- live chat: a visitor opens a chat, asks for a person, the chat waits; a signed-out request to the staff inbox is refused
  const chatCall = async (b: Record<string, unknown>) => (await (await fetch(`${BASE}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json()) as { ok: boolean; token?: string; status?: string };
  const chat = await chatCall({ action: 'open', vid: '00000000-0000-4000-8000-0000000000aa', page: '/about', greet: true });
  check('a visitor opens a chat and gets a secret token', chat.ok === true && /^[0-9a-f]{64}$/.test(chat.token ?? ''), JSON.stringify(chat));
  const asked = await chatCall({ action: 'person', token: chat.token });
  check('asking for a person puts the chat in the waiting list', asked.ok === true && asked.status === 'waiting', JSON.stringify(asked));
  check('the staff chat route refuses a signed-out request', (await fetch(`${BASE}/api/staff/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"action":"inbox"}' })).status === 401);

  // ---- the tick: careers from the hub feed
  const tick = await fetch(`${BASE}/api/tick?all=1`, { method: 'POST', headers: { authorization: 'Bearer smoke-t' + 'ick-sec' + 'ret-012' + '3456789' } });
  const tickBody = await tick.json() as { ok: boolean; jobs: Array<{ name: string; ok: boolean }> };
  check('the tick runs every job', tick.status === 200 && tickBody.ok && tickBody.jobs.length === 9, JSON.stringify(tickBody));
  const careersHtml = await (await get('/careers')).text();
  check('a role from the hub feed appears on /careers', careersHtml.includes('Field Crew') && careersHtml.includes('Operations Assistant'));
  check('a role tagged with its business filters by business', !(await (await get('/careers?business=cleanguys')).text()).includes('Operations Assistant</h2>'));
  for (let i = 0; i < 40 && (await get('/careers/sales')).status !== 410; i++) await new Promise((r) => setTimeout(r, 250));
  check('a role that left the feed answers 410', (await get('/careers/sales')).status === 410 && (await get('/careers/old-role')).status === 410, `sales ${(await get('/careers/sales')).status}`);
  check('its country pages answer 410 too', (await get('/careers/sales/canada')).status === 410);
  check('an unknown role answers 404', (await get('/careers/no-such-role')).status === 404);
  check('a country the role is not open in answers 404', (await get('/careers/operations-assistant/india')).status === 404);
  const feed = await get('/api/careers/roles?business=cleanguys');
  const feedBody = await feed.json() as { roles: Array<Record<string, string>>; updated_at: string };
  check('the careers feed for business sites has exactly the agreed shape', feed.status === 200 && feedBody.roles.length === 1 && Object.keys(feedBody.roles[0]!).join(',') === 'id,title,business,type,location,summary,apply_url'
    && feedBody.roles[0]!.apply_url === `${BASE}/careers/field-crew/apply` && !Number.isNaN(Date.parse(feedBody.updated_at)) && feed.headers.get('access-control-allow-origin') === '*', JSON.stringify(feedBody).slice(0, 300));
  const line = await get('/api/line?business=boook');
  check('the shared line answers in E.164', line.status === 200 && (await line.json() as { phone_e164: string }).phone_e164 === '+16475753377');
  const all = (await (await get('/api/careers/roles')).json()) as { roles: Array<Record<string, string>> };
  check('the feed without a business lists every open hub role and nothing outside it', all.roles.length === 2 && !/piggy/i.test(JSON.stringify(all)), JSON.stringify(all).slice(0, 300));
  check('/careers never names PiggyBank', !/piggy/i.test(careersHtml));
  const rolePage = await (await get('/careers/operations-assistant')).text();
  check('the role page carries no pay line when the hub has none', !/>Pay</.test(rolePage));
  const place = await get('/careers/operations-assistant/philippines');
  check('a role and country page answers 200', place.status === 200);

  // ---- the enquiry form end to end
  const sent = await postForm('/contact', { name: 'Smoke Tester', email: 'smoke.tester@example.test', phone: '', company: 'Example Co', topic: 'partnership', about: 'cleanguys', message: 'Hello <b>there</b>', consent: 'on', website: '' });
  check('the enquiry form accepts a good message', sent.status === 200 && sent.html.includes('we got your message'), `status ${sent.status}`);
  const [lead] = await sql`select id, brand_id, topic, consent_marketing, status from app.lead where email = 'smoke.tester@example.test'`;
  check('the enquiry is stored, tagged and consented', !!lead && lead.brand_id === 'cleanguys' && lead.topic === 'partnership' && lead.consent_marketing === true, JSON.stringify(lead));
  const mails = await sql`select template, category, to_address, html, status from app.notification_outbox where lead_id = ${lead?.id ?? null} order by template`;
  check('the outbox holds the enquiry received email and the staff notice', mails.some((m) => m.template === 'enquirer_request_received' && m.to_address === 'smoke.tester@example.test') && mails.some((m) => m.template === 'staff_enquiry_new' && m.category === 'staff'), mails.map((m) => m.template).join(','));
  check('what the visitor typed is escaped in the email', mails.every((m) => !m.html.includes('<b>there</b>')) && mails.some((m) => m.html.includes('&lt;b&gt;there&lt;/b&gt;')));
  check('every email is in the Almash theme and names no other sender', mails.every((m) => m.html.includes('>Almash</a>') && m.html.includes('#C0392B')));
  const consent = await sql`select brand_id, channel, status from app.contact_consent where email = 'smoke.tester@example.test'`;
  check('consent is recorded for Almash only', consent.length === 1 && consent[0]!.brand_id === 'almash' && consent[0]!.status === 'granted', JSON.stringify(consent));
  const leads = await signed('GET', '/internal/v1/leads?status=new');
  check('the enquiry is in the internal API leads the hub reads', leads.status === 200 && leads.json!.data.some((l: { id: string }) => l.id === lead?.id));
  const bad = await postForm('/contact', { name: '', email: 'not-an-email', message: '', website: '' });
  check('a form that cannot send lists what is missing and keeps what was typed', bad.html.includes('Fix these') && bad.html.includes('not-an-email'), 'no problem list');
  const bot = await postForm('/contact', { name: 'Bot', email: 'bot@example.test', message: 'spam', website: 'http://spam.example.test' });
  check('the hidden field stops a bot', bot.html.includes('bot check') && (await sql`select 1 from app.lead where email = 'bot@example.test'`).length === 0);

  // ---- the old relay
  const relay = (origin: string | null, body: unknown) => fetch(`${BASE}/api/contact`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });
  const r1 = await relay('https://cleanguys.ca', { name: '<script>alert(1)</script>', email: 'relay@example.test', message: 'Quote please', source: 'cleanguys' });
  check('the relay accepts a brand site form', r1.status === 200 && r1.headers.get('access-control-allow-origin') === 'https://cleanguys.ca');
  check('the relay refuses another origin', (await relay('https://anything.vercel.app', { name: 'x', email: 'x@example.test' })).status === 403);
  const relayMail = await sql`select o.html, o.to_address from app.notification_outbox o join app.lead l on l.id = o.lead_id where l.email = 'relay@example.test'`;
  check('the relay emails staff only, never the customer in another brand name', relayMail.length > 0 && relayMail.every((m) => m.to_address !== 'relay@example.test' && !m.html.includes('<script>')));
  const notify = await fetch(`${BASE}/api/notify`, { method: 'POST', headers: { authorization: 'Bearer smoke-n' + 'otify-s' + 'ecret-0' + '1234567' + '89', 'content-type': 'application/json' }, body: JSON.stringify({ brand: 'zillions', type: 'order_shipped', email: 'c@example.test' }) });
  check('the notify relay accepts the call and stores field names only', notify.status === 200 && (await sql`select fields from app.relay_event where kind = 'order_shipped'`)[0]?.fields.includes('email') === true);
  check('the blog feed answers', (await get('/api/blogs?brand=zillions')).status === 200);

  // ---- staff sign-in through the hub
  const start = await get('/sso/start?next=/staff/settings');
  const to = new URL(start.headers.get('location') ?? 'http://x');
  const flowCookie = (start.headers.get('set-cookie') ?? '').split(';')[0]!;
  check('/sso/start sends the person to the hub with a state and nonce', to.pathname === '/sso/authorize' && to.searchParams.get('biz') === 'almash' && !!to.searchParams.get('nonce'));
  const staffUser = { id: OWNER, email: 'owner@example.test', name: 'Test Owner', role: 'admin', owner: true };
  const once = await hub.assertion({ aud: 'almash', nonce: to.searchParams.get('nonce')!, staff: staffUser });
  nextAssertion = async () => once;
  const cb = await get(`/sso/callback?code=${'c'.repeat(40)}&state=${to.searchParams.get('state')}`, { headers: { cookie: flowCookie } });
  const session = (cb.headers.getSetCookie().find((c) => c.startsWith('__Host-almash_staff=')) ?? '').split(';')[0]!;
  check('the callback starts a staff session and returns to the page asked for', cb.status === 303 && cb.headers.get('location')?.endsWith('/staff/settings') === true && session.length > 30, `status ${cb.status} ${cb.headers.get('location')}`);
  const replay = await get(`/sso/callback?code=${'c'.repeat(40)}&state=${to.searchParams.get('state')}`, { headers: { cookie: flowCookie } });
  check('the same assertion is refused a second time', replay.headers.get('location')?.includes('/sso-refused') === true);
  nextAssertion = () => hub.assertion({ aud: 'zillions', nonce: to.searchParams.get('nonce')!, staff: staffUser });
  check('an assertion for another business is refused', (await get(`/sso/callback?code=${'d'.repeat(40)}&state=${to.searchParams.get('state')}`, { headers: { cookie: flowCookie } })).headers.get('location')?.includes('bad_audience') === true);
  for (const p of ['/staff', '/staff/enquiries', `/staff/enquiries/${lead?.id}`, '/staff/visitors', '/staff/careers', '/staff/outbox', '/staff/health', '/staff/settings', '/staff/guide', '/staff/academy', '/staff/academy-setup', '/staff/deck']) {
    const r = await get(p, { headers: { cookie: session } });
    const t = await r.text();
    check(`staff page ${p.replace(String(lead?.id), ':id')} renders for an admin`, r.status === 200 && t.includes('Almash site') && !LONG_DASH.test(t), `status ${r.status}`);
  }
  // a non-admin is refused admin pages by the database
  const st = await get('/sso/start');
  const to2 = new URL(st.headers.get('location')!);
  nextAssertion = () => hub.assertion({ aud: 'almash', nonce: to2.searchParams.get('nonce')!, staff: { id: '00000000-0000-4000-8000-000000000002', email: 'staff@example.test', name: 'Test Staff', role: 'staff' } });
  const cb2 = await get(`/sso/callback?code=${'e'.repeat(40)}&state=${to2.searchParams.get('state')}`, { headers: { cookie: (st.headers.get('set-cookie') ?? '').split(';')[0]! } });
  const session2 = (cb2.headers.getSetCookie().find((c) => c.startsWith('__Host-almash_staff=')) ?? '').split(';')[0]!;
  check('a staff role reads enquiries', (await get('/staff/enquiries', { headers: { cookie: session2 } })).status === 200);
  const refused = await (await get('/staff/settings', { headers: { cookie: session2 } })).text();
  check('a staff role is refused Settings by the database', refused.includes('This is for administrators') && !refused.includes('Sender of every email'));
  const out = await fetch(`${BASE}/sso/logout`, { method: 'POST', headers: { cookie: session2, origin: BASE }, redirect: 'manual' });
  check('sign out revokes the session at once', out.status === 303 && (await get('/staff', { headers: { cookie: session2 } })).headers.get('location')?.includes('/sso/start') === true);

  // ---- the v1 contract, the shared line's lookup and a hub action
  const actorAdmin = () => hub.actor({ aud: 'almash', staffId: OWNER, role: 'admin' });
  const conf = await runConformance({ base: BASE, key: KEY, otherKey: { id: 'hub-to-zillions-test', secret: 'another-secret-0123456789abcdef' }, actors: { money: await actorAdmin(), noMoney: await hub.actor({ aud: 'almash', staffId: '00000000-0000-4000-8000-000000000002', role: 'staff' }) } });
  for (const c of conf) check(`contract: ${c.name}`, c.ok, c.detail);
  await sql`update app.lead set phone = '+15550100123' where id = ${lead?.id ?? null}`;
  const known = await signed('GET', `/internal/v1/customers/lookup?phone=${encodeURIComponent('+15550100123')}`, { actor: await actorAdmin() });
  check('the caller lookup finds a known number with its open items', known.status === 200 && known.json!.data.items.some((i: { open: boolean; kind: string }) => i.open && i.kind === 'lead'), JSON.stringify(known.json));
  check('the caller lookup answers 404 for a number that is not ours', (await signed('GET', `/internal/v1/customers/lookup?phone=${encodeURIComponent('+15550100999')}`, { actor: await actorAdmin() })).status === 404);
  const idem = crypto.randomUUID();
  const act = await signed('POST', '/internal/v1/actions', { body: { action: 'lead.status', target: { kind: 'lead', id: lead?.id }, params: { status: 'contacted' } }, actor: await actorAdmin(), idem });
  const again = await signed('POST', '/internal/v1/actions', { body: { action: 'lead.status', target: { kind: 'lead', id: lead?.id }, params: { status: 'lost' } }, actor: await actorAdmin(), idem });
  const [after] = await sql`select status, (select count(*) from app.todo t where t.lead_id = l.id and t.done_at is null)::int as open_todos from app.lead l where id = ${lead?.id ?? null}`;
  check('a hub action changes the lead once; the replayed key returns the first answer', act.status === 200 && again.json?.data?.audit_id === act.json?.data?.audit_id && after?.status === 'contacted', JSON.stringify({ act: act.status, after }));
  check('answering the enquiry closed its to-do by itself', after?.open_todos === 0);
  const revoke = await signed('POST', '/internal/v1/staff/revoke', { body: { staff_id: OWNER } });
  check('the hub ends a person: their session stops at once', revoke.status === 200 && (await get('/staff', { headers: { cookie: session } })).status !== 200);
  await sql`update app.staff set active = true where id = ${OWNER}`;

  // ---- careers application to the hub, emails out
  const applyPage = await postForm('/careers/operations-assistant/apply', { name: 'Apply Tester', email: 'apply@example.test', phone: '', country: 'PH', experience: 'Three years answering customers by phone, text and chat.', about: '', website: '' });
  const got = applied[0] as { role?: string; country?: string; source?: string } | undefined;
  check('an application lands in the hub pipeline with its role', applyPage.html.includes('Application received') && got?.role === 'operations-assistant' && got?.country === 'PH' && got?.source === 'almash.ca', JSON.stringify(got));
  check('an application from a country the role is closed in is refused here', (await postForm('/careers/field-crew/apply', { name: 'A', email: 'a@example.test', country: 'PH', experience: 'Plenty of experience in this kind of work.', website: '' })).html.includes('not open'));
  await fetch(`${BASE}/api/tick?all=1`, { method: 'POST', headers: { authorization: 'Bearer smoke-t' + 'ick-sec' + 'ret-012' + '3456789' } });
  const queued = await sql`select count(*)::int as n from app.notification_outbox where status = 'queued' and send_after <= now()`;
  check('the tick sends the queued emails', queued[0]!.n === 0, `${queued[0]!.n} still queued`);
  const beacon = await fetch(`${BASE}/api/t`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36', origin: BASE }, body: JSON.stringify({ sid: crypto.randomUUID(), vid: crypto.randomUUID(), consent: 'essential', landing: '/', events: [{ k: 'page_view', path: '/brands' }] }) });
  check('the beacon stores a page view with a hashed visitor key', beacon.status === 204 && (await sql`select visitor from app.visitor_signal where path = '/brands'`).some((v) => /^[0-9a-f]{16}$/.test(v.visitor)));
  const visit = await fetch(`${BASE}/api/visit`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Macintosh) Safari/605' }, body: '{"e":"page","s":"smoke-session-1","p":"/brands"}' });
  check('a sign of life counts for the hub as a visitor on the site now', visit.status === 204 && (await sql`select app.live_map_data() ->> 'live_now' as n`)[0]?.n === '1');
  const quiet = await fetch(`${BASE}/api/visit`, { method: 'POST', headers: { 'content-type': 'application/json', 'sec-gpc': '1', 'user-agent': 'Mozilla/5.0 (Macintosh) Safari/605' }, body: '{"e":"page","s":"smoke-session-2","p":"/brands"}' });
  check('a browser that says not to track is not counted', quiet.status === 204 && (await sql`select count(*)::int as n from app.visit_live where session = 'smoke-session-2'`)[0]?.n === 0);

  // ---- SEO
  const audit = await runAudit({ base: BASE, siteTypes: ['Organization', 'WebSite'], noindexPaths: ['/staff', '/careers/operations-assistant/apply', '/unsubscribe', '/confirm'], mustDisallow: ['/staff', '/api/', '/internal/', '/sso'],
    rulesFor: (p) => (p === '/' ? {} : { requireTypes: ['BreadcrumbList'] }) });
  check(`SEO audit: ${audit.pages} pages, ${audit.sitemapUrls} sitemap addresses, no problems`, audit.problems.length === 0, audit.problems.slice(0, 8).map((p) => `${p.where}: ${p.message}`).join(' | '));
  const sitemap = await (await get('/sitemap.xml')).text();
  check('the sitemap lists a careers page only when it passes the quality gate', sitemap.includes('/careers/operations-assistant</loc>') === !/noindex/.test(rolePage.slice(0, rolePage.indexOf('</head>'))));
  check('private paths are not in the sitemap', !/\/staff|\/apply|\/api\//.test(sitemap));
  const llms = await (await get('/llms.txt')).text();
  check('llms.txt is served and lists the companies', llms.startsWith('# Almash') && llms.includes('/brands/cleanguys'));
  const og = await get('/og?title=Almash');
  check('the share image is a PNG (REQ-090)', og.status === 200 && og.headers.get('content-type') === 'image/png');
} catch (e) {
  check('the smoke run finished', false, (e as Error).stack?.slice(0, 600));
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
if (failed.length && process.env.SMOKE_LOG) console.log(log.slice(-3000));
await stop(failed.length ? 1 : 0);
