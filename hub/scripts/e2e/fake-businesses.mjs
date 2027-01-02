// Eight fake businesses on the hub contract (packages/kit/src/internal), for the hub's browser tests (REQ-116).
// Each answers every read the hub makes, checks the hub's signature, asks for the actor token where the contract does,
// changes its own data on an action, and keeps a log of what it was asked to do. Made-up names, example.test addresses.
//   import { startFakes } from './fake-businesses.mjs'     (node --experimental-strip-types)
// setMode(slug, 'ok' | 'down' | 'slow' | 'error' | 'bad' | 'empty' | 'many') plays a failure.
import { createServer } from 'node:http';
import { H, verifySignature } from '../../../packages/kit/src/internal/sign.ts';
import { parseApprovalAction } from '../../../packages/kit/src/internal/bridge.ts';
import { isoDay } from '../../../packages/kit/src/time/clock.ts';

export const BRANDS = [
  ['almash', 'Almash', 'enquiry'], ['zillions', 'Zillions', 'order'], ['cleanguys', 'CleanGuys', 'job'], ['adrunners', 'AdRunners', 'booking'],
  ['tokenrocket', 'TokenRocket', 'order'], ['ajar', 'Ajar', 'rental'], ['boook', 'Boook', 'booking'], ['buyback', 'BuyBack Program', 'order']
];
export const FIRST_PORT = Number(process.env.HUB_E2E_BIZ_PORT ?? 3210);
const FIRST = ['Avery', 'Blake', 'Casey', 'Devon', 'Emery', 'Finley', 'Gray', 'Harper', 'Indigo', 'Jules', 'Kai', 'Logan'];
const LAST = ['Sample', 'Tester', 'Example', 'Placeholder', 'Mockford', 'Demoson'];
const person = (i) => `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`;
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const ahead = (min) => new Date(Date.now() + min * 60_000).toISOString();
const DAY = 1440;
// from noon: late in the evening, 24 hours back over a clock change is the same day twice
const ymd = (n) => new Date(Date.parse(`${isoDay(Date.now())}T12:00:00Z`) - n * DAY * 60_000).toISOString().slice(0, 10);

function build(slug, kind, b) {
  const leads = Array.from({ length: 18 }, (_, i) => ({ id: `L${b}${i}`, created_at: ago(35 + i * i * 47 + b * 13), status: ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost'][i % 6],
    source: ['Google', 'Instagram', 'Referral', 'Phone', null][i % 5], name: i === 3 ? 'A person with a very long full name that goes on, and a company name after it Limited' : person(i + b * 3), has_email: true, has_phone: i % 2 === 0,
    assignee_staff_id: null, last_contact_at: i % 3 ? ago(20 + i * 400) : null, next_step: i % 4 === 1 ? 'Call back with the price' : null, message: i % 4 ? null : 'Can you do it on Tuesday, and what does it cost?', value_cents: i % 5 === 4 ? null : 12500 + i * 7300, currency: 'CAD', customer_id: null,
    // every brand scores on its own scale, and one sends no score yet
    ...(slug === 'adrunners' ? {} : { heat: ((i * 37 + b) % 100) * (b % 2 ? 2 : 1) }), url: `/staff/leads/L${b}${i}` }));
  const orders = Array.from({ length: 16 }, (_, i) => ({ id: `O${b}${i}`, kind, number: `${slug.slice(0, 2).toUpperCase()}-${1000 + i}`, status: ['new', 'in_progress', 'waiting_for_customer', 'completed', 'cancelled'][i % 5],
    status_group: ['new', 'active', 'waiting', 'done', 'cancelled'][i % 5], placed_at: ago(90 + i * 700), starts_at: ahead(i * 600), ends_at: null, customer_id: `C${b}${i % 6}`, customer_name: person(i + b), total_cents: 9900 + i * 4100,
    paid_cents: i % 2 ? 9900 + i * 4100 : 0, balance_cents: i % 2 ? 0 : 9900 + i * 4100, currency: 'CAD', assignee_staff_id: null, url: `/staff/orders/O${b}${i}` }));
  const todos = Array.from({ length: 7 }, (_, i) => ({ id: `T${b}${i}`, kind: 'todo', title: ['Reply to a quote question', 'Check the proof before printing', 'Confirm the address for tomorrow', 'Call the supplier', 'Update the photo on the home page', 'Chase a missing form', 'Approve the week schedule'][i],
    detail: i % 2 ? 'The customer asked twice. Answer before the end of the day so the work can start on time.' : null, priority: ['high', 'normal', 'normal', 'low', 'low', 'normal', 'high'][i], due_at: i < 4 ? (i === 0 ? ago(300) : ahead(i * 300)) : null,
    role: [null, 'sales', 'service', null, 'admin', 'finance', 'admin'][i], assignee_staff_id: null, status: 'open', url: `/staff/todos/T${b}${i}`, opened_at: ago(60 + i * 900), closed_at: null }));
  todos.push({ id: `T${b}chat`, kind: 'agent_handback', title: 'The Support agent left a chat for a person', detail: 'They wrote: Are two units free from Friday to Sunday, and what is the deposit?', priority: 'high', due_at: null,
    role: null, assignee_staff_id: null, status: 'open', url: `/staff/chat?c=${b}7`, opened_at: ago(12 + b * 40), closed_at: null });
  const alerts = [
    { id: `A${b}0`, severity: 'high', title: 'A card payment failed twice', detail: 'Order 1004: the bank said no. Ask for another card.', role: 'finance', url: '/staff/alerts', raised_at: ago(80), cleared_at: null },
    { id: `A${b}1`, severity: 'normal', title: 'The nightly backup ran late', detail: null, role: null, url: '/staff/alerts', raised_at: ago(400), cleared_at: null },
    { id: `A${b}2`, severity: 'low', title: 'A new review came in', detail: 'Four stars.', role: null, url: '/staff/reviews', raised_at: ago(900), cleared_at: b % 2 ? ago(100) : null }];
  const approvals = [
    ['social_post', 'Instagram post for Friday', 'Fresh work from this week. Three photos and a short caption.\nLink in bio.', null, false],
    ['review_reply', 'A 4 star review needs a reply', '"Great work, a little late." From a customer in Toronto.', null, false],
    ['quote', 'Quote over the usual discount', '15 percent off for a repeat customer.', 84500, false],
    ['content', 'New page text: opening hours', null, null, false],
    ['refund', 'Refund for a cancelled order', 'The customer cancelled the same day.', 12900, true],
    ['payout', 'Weekly payout to a supplier', null, 230000, true]
  ].map(([k, title, detail, amount, money], i) => ({ id: `${k}:${b}${i}`, kind: k, title, detail, amount_cents: amount, currency: amount ? 'CAD' : null, money, decide: money ? 'portal' : 'hub', role: i === 2 ? 'sales' : money ? 'finance' : null,
    requested_by: person(i + b), url: '/staff/approvals', raised_at: ago(40 + i * 200), due_at: i === 0 ? ahead(600) : null }));
  const activity = Array.from({ length: 14 }, (_, i) => ({ id: `X${b}${i}`, at: ago(10 + i * 95), actor_staff_id: null, actor_label: i % 3 ? person(i) : 'The website', verb: 'changed', object_kind: 'order', object_id: `O${b}${i}`,
    summary: ['Order moved to in progress', 'A new lead came in', 'Payment received', 'Quote sent'][i % 4], url: `/staff/orders/O${b}${i}` }));
  const customers = Array.from({ length: 8 }, (_, i) => ({ id: `C${b}${i}`, kind: 'customer', name: person(i), email: `${person(i).toLowerCase().replace(' ', '.')}@example.test`, email_verified: i < 4 || b === 1, phone: i === 5 ? `+1555010${b}${i}0` : `+155501${String(i).padStart(2, '0')}00`,
    phone_verified: i % 2 === 0, updated_at: ago(500 - i), deleted: false }));
  const days = Array.from({ length: 200 }, (_, i) => { const g = 20000 + ((i * 7919 + b * 1777) % 60) * 1500; return { day: ymd(i), currency: slug === 'tokenrocket' && i % 9 === 0 ? 'USD' : 'CAD', gross_cents: g, refunds_cents: i % 11 === 0 ? 4500 : 0, fees_cents: Math.round(g * 0.03),
    net_cents: g - Math.round(g * 0.03) - (i % 11 === 0 ? 4500 : 0), payouts_cents: i % 7 === 0 ? 90000 : 0, outstanding_cents: 45000 + b * 1000, orders_count: 1 + (i % 6), average_order_cents: 9000, by_method: {} }; });
  return { leads, orders, todos, alerts, approvals, activity, customers, days };
}

// the live map's data (kit live-map). Two businesses do not have the route yet, so the hub's page shows both sorts.
const UNMAPPED = ['ajar', 'buyback'];
const PLACES = [['Toronto', 'ON', 'CA', 43.65, -79.38], ['Mississauga', 'ON', 'CA', 43.59, -79.64], ['Hamilton', 'ON', 'CA', 43.26, -79.87], ['Ottawa', 'ON', 'CA', 45.42, -75.7], ['Montreal', 'QC', 'CA', 45.5, -73.57], ['Vancouver', 'BC', 'CA', 49.28, -123.12], ['Calgary', 'AB', 'CA', 51.05, -114.07], ['New York', 'NY', 'US', 40.71, -74.01], ['London', '', 'GB', 51.51, -0.13], ['Dubai', '', 'AE', 25.2, 55.27]];
function liveMap(b, empty) {
  const pins = empty ? [] : PLACES.filter((_, i) => i < 3 || (i + b) % 3 === 0).map(([city, region, country, lat, lng], i) => (i === 1
    ? { id: `lead:${b}${i}`, kind: 'lead', lat, lng, city, region, country, title: person(i + b), detail: 'Asked for a price', status: 'New', at: ago(20 + i), href: `/staff/leads/L${b}${i}`, live: false }
    : { id: `visit:${b}${i}`, kind: 'visitor', lat, lng, city, region, country, path: ['/', '/pricing', '/contact'][i % 3], source: ['google', 'instagram', 'direct'][i % 3], device: i % 2 ? 'desktop' : 'phone', at: ago(i * 3), started_at: ago(i * 3 + 4), pages: 1 + i, live: i < 3 || b % 2 === 0 }));
  return { at: new Date().toISOString(), stale: false, live_now: pins.filter((p) => p.live).length, today: empty ? 0 : 40 + b * 7, days: Array.from({ length: 7 }, (_, i) => ({ day: ymd(6 - i), n: empty ? 0 : 20 + ((i * 13 + b * 5) % 30) })), pins, unplaced: b % 2 };
}

const CATALOG = [
  ['staff_read', 'visitors_live', 'visitors', 'Live visitors', '/staff/visitors'], ['staff_read', 'visitors_history', 'visitors', 'Visitor history', '/staff/visitors'], ['staff_read', 'customers', 'customers', 'Customers', '/staff/customers'],
  ['staff_read', 'work_board', 'work', 'Work board', '/staff/work'], ['admin_read', 'settings', 'running', 'Settings', '/admin/settings'], ['admin_read', 'audit', 'running', 'Audit log', '/admin/audit'], ['admin_read', 'payout_runs', 'money', 'Payout runs', '/admin/payouts'],
  ['ops_read', 'reviews', 'content', 'Reviews', '/staff/reviews'], ['admin_do', 'settings_save', 'running', 'Save settings', '/admin/settings']
].map(([call, name, area, label, path]) => ({ call, name, area, label, path }));

export async function startFakes({ keys, first = FIRST_PORT }) {
  const state = {}, log = [], servers = [];
  for (const [b, [slug, name, kind]] of BRANDS.entries()) {
    const s = (state[slug] = { mode: 'ok', data: build(slug, kind, b), seen: new Map() });
    const role = (r, label, is_admin = false, functions = []) => ({ role: r, label, description: '', is_admin, functions });
    const meta = { biz: slug, name, roles: [role('admin', 'Admin', true), role('sales', 'Sales'), role('service', 'Service', false, ['phones', 'chat']), role('finance', 'Finance', false, ['refunds']), role('field', 'Field'), role('staff', 'Staff'), role('demo_reviewer', 'Demo reviewer')],
      order_kinds: [kind], lead_statuses: [], order_statuses: [], actions: [], metrics: [] };
    const server = createServer(async (req, res) => {
      const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', 'x-almash-contract': 'v1', 'x-almash-schema': '0042' }); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
      const ok = (data, next = null) => send(200, { data, next_cursor: next, as_of: new Date().toISOString() });
      const fail = (status, code, message) => send(status, { error: { code, message } });
      let raw = ''; for await (const c of req) raw += c;
      const url = new URL(req.url, 'http://x'); const path = url.pathname.replace('/internal/v1', '');
      if (s.mode === 'down') { req.socket.destroy(); return; }
      if (s.mode === 'slow') await new Promise((r) => setTimeout(r, 10_000));
      if (s.mode === 'error') return send(500, '<html>Internal Server Error</html>');
      const v = verifySignature({ headers: (n) => req.headers[n], method: req.method, pathAndQuery: req.url, body: raw, keys: keys[slug] });
      if (!v.ok) { log.push({ slug, path, refused: v.reason }); return fail(401, 'unauthorized', 'The request signature is not valid.'); }
      const actor = req.headers[H.actor] ? JSON.parse(Buffer.from(req.headers[H.actor].split('.')[1], 'base64url').toString()) : null;
      if (s.mode === 'bad' && path !== '/health') return ok({ changes: 7, rows: 'not a list', todos: [{ id: null }], alerts: 'none', counts: { x: 'y' } });
      const d = s.mode === 'empty' ? { leads: [], orders: [], todos: [], alerts: [], approvals: [], activity: [], customers: [], days: [] } : s.data;
      const lots = (rows) => (s.mode === 'many' ? Array.from({ length: 500 }, (_, i) => ({ ...rows[i % rows.length], id: `${rows[i % rows.length].id}m${i}` })) : rows);
      const list = (rows) => { const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 50)); const at = Number(url.searchParams.get('cursor')) || 0; return ok(rows.slice(at, at + limit), rows.length > at + limit ? String(at + limit) : null); };
      const need = () => (actor ? false : (fail(401, 'actor_required', 'This call needs an actor.'), true));
      const open = d.leads.filter((l) => !['won', 'lost', 'spam'].includes(l.status)).length;
      if (req.method === 'GET') switch (path) {
        case '/health': return ok({ ok: true, biz: slug, version: 'test-1', schema: '0042', db_schema: '0042', contract: 'v1', time: new Date().toISOString() });
        case '/meta': return ok(meta);
        case '/changes': return ok({ todos: lots(d.todos), alerts: d.alerts, activity: d.activity, approvals: d.approvals, counts: { open_leads: open, open_orders: 6 + b, unanswered: b % 3, open_todos: d.todos.length } }, new Date().toISOString());
        case '/todos': return list(lots(d.todos));
        case '/leads': return list(lots(d.leads).filter((l) => !url.searchParams.get('status') || l.status === url.searchParams.get('status')));
        case '/orders': return list(lots(d.orders).filter((o) => !url.searchParams.get('customer_id') || o.customer_id === url.searchParams.get('customer_id')));
        case '/money/days': { const f = url.searchParams.get('from'), t = url.searchParams.get('to'); return ok(d.days.filter((x) => x.day >= f && x.day <= t)); }
        case '/customers/changes': return ok(url.searchParams.get('cursor') ? [] : d.customers, 'end');
        case '/customers/lookup': { if (need()) return; const c = d.customers.find((x) => x.id === url.searchParams.get('id') || x.phone === url.searchParams.get('phone')); if (!c) return fail(404, 'not_found', 'No one here has that contact.');
          return ok({ id: c.id, kind: 'customer', name: c.name, since: ago(200 * DAY), orders_count: 4, lifetime_cents: 81200, currency: 'CAD', last_order_at: ago(9 * DAY), open_orders: 1, consent: { email: 'yes', text: 'no' }, flags: ['vip'], url: `/staff/customers/${c.id}`,
            items: [{ kind: 'job', id: `O${b}1`, label: 'Order 1001', status: 'in progress', at: ago(300), open: true }] }); }
        case '/live-map': return need() || (UNMAPPED.includes(slug) ? fail(404, 'not_found', 'No such route.') : ok(liveMap(b, s.mode === 'empty')));
        case '/summary': return ok({ open_orders: 6 + b, open_leads: open, revenue_30d_cents: 1234500 + b, site_up: true });
        case '/door/catalog': return need() || ok(CATALOG.filter((c) => actor.role === 'admin' || !c.call.startsWith('admin_')));
      }
      const body = raw ? JSON.parse(raw) : {};
      if (req.method === 'POST') {
        if (path === '/door') { if (need()) return; if (body.call.startsWith('admin_') && actor.role !== 'admin') return fail(403, 'forbidden', 'That role may not do this.');
          if (body.name === 'visitors_live') return ok({ result: { on_site_now: 3 + b, visitors: s.mode === 'empty' ? [] : d.customers.slice(0, 3).map((c, i) => ({ id: `V${i}`, page: ['/', '/pricing', '/contact'][i], city: ['Toronto', 'Ottawa', 'Montreal'][i], came_from: 'Google', minutes_on_site: 2 + i, url: '/staff/visitors' })) }, audit_id: null });
          return ok({ result: { rows: d.orders.slice(0, 5).map((o) => ({ id: o.id, number: o.number, status: o.status, total_cents: o.total_cents, placed_at: o.placed_at, url: o.url })), updated_at: new Date().toISOString() }, audit_id: null }); }
        // what was agreed in a call (0065): one business takes it, the others do not have the route yet
        if (path === '/calls/steps' && slug === 'cleanguys') { log.push({ slug, path, body }); return ok({ taken: true, item: 'AG-1' }); }
        if (path === '/staff/sync' || path === '/staff/revoke') { log.push({ slug, path, body }); return ok({ ok: true }); }
        if (path === '/actions') {
          if (need()) return;
          const key = req.headers['idempotency-key']; if (!key) return fail(400, 'idempotency_key_required', 'Idempotency-Key header is required.');
          if (s.seen.has(key)) return ok(s.seen.get(key));
          log.push({ slug, path, actor: actor.sub, role: actor.role, ...body });
          try { const ap = parseApprovalAction(body); if (ap) { const n = s.data.approvals.findIndex((x) => x.id === ap.id); if (n < 0) return fail(404, 'not_found', 'That item is gone.'); s.data.approvals.splice(n, 1); } } catch (e) { return fail(e.status ?? 422, e.code ?? 'refused', e.message); }
          const [what, verb] = body.action.split('.'); const row = what === 'todo' ? s.data.todos.find((t) => t.id === body.target.id) : what === 'lead' ? s.data.leads.find((l) => l.id === body.target.id) : null;
          if ((what === 'todo' || what === 'lead') && !row) return fail(404, 'not_found', 'That item was not found.');
          if (verb === 'close') Object.assign(row, { status: 'done', closed_at: new Date().toISOString() });
          if (verb === 'assign') row.assignee_staff_id = body.params.staff_id;
          if (verb === 'snooze') row.status = 'snoozed';
          if (verb === 'status') row.status = body.params.status;
          if (verb === 'note') row.last_contact_at = new Date().toISOString();
          const answer = { ok: true, audit_id: `biz-${log.length}` }; s.seen.set(key, answer); return ok(answer);
        }
      }
      return fail(404, 'not_found', 'Not found.');
    });
    await new Promise((r) => server.listen(first + b, '127.0.0.1', r));
    servers.push(server);
  }
  return { state, log, setMode: (slug, mode) => { if (slug === '*') for (const k of Object.keys(state)) state[k].mode = mode; else state[slug].mode = mode; }, stop: () => Promise.all(servers.map((s) => new Promise((r) => { s.closeAllConnections(); s.close(r); }))) };
}
