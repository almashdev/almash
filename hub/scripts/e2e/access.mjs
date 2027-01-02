// What each role may do, asked straight of the server action and the APIs, not through the buttons (REQ-116). Start rig.mjs first.
//   node --experimental-strip-types scripts/e2e/access.mjs
import { randomUUID } from 'node:crypto';
import { BASE, ROLES, accounts, actAs, chromium, control, learnAction, signIn, sql } from './lib.mjs';

const browser = await chromium.launch(); let bad = 0, checks = 0;
const check = (name, ok, detail = '') => { checks++; if (!ok) { bad++; console.log(`FAIL ${name} ${detail}`); } };
const ownerS = await signIn(browser, 'owner'); await learnAction(ownerS.page);
const u = accounts.sales.id, x = randomUUID();
const [cand] = await sql(`select id from hub.hire_candidate where stage = 'offer' limit 1`);
const OWNER = [['staff.invite', { email: 'x@example.test', name: 'X' }], ['staff.grant', { staff: u, business: 'zillions', role: 'admin' }], ['staff.end', { staff: u, business: 'zillions' }], ['staff.status', { staff: u, status: 'suspended' }],
  ['staff.reset2fa', { staff: u }], ['session.revoke', { session: x }], ['goal.save', { business: 'zillions', currency: 'CAD', amount: 1 }], ['business.save', { slug: 'zillions', name: 'Z', internal_url: 'http://x', public_url: 'https://x', sso_redirect: 'https://x/cb', status: 'paused' }],
  ['person.login', { person: x, email: 'x@example.test', stop: true, reason: 'no reason' }], ['business.key', { business: 'zillions', direction: 'hub_to_biz' }], ['payment.accept', { business: 'zillions', path: '/checkout', causes: ['x'] }], ['card.save', { slug: 'zillions', name: 'Z', mode: 'contract' }], ['hire.make', { id: cand.id }], ['audit.check', {}], ['quo.connect', {}],
  ['line.save', { id: 'main', e164: '+15550100009', label: 'No' }], ['quo.key', { key: 'not-a-real-key-0001' }], ['quo.key_remove', {}], ['growth.operator', { business: 'zillions', staff: u, on: true }], ['onboarding.links', { team: '', sales: '' }]];
const ADMIN = [['meeting.save', { minutes: 45 }], ['agent.set', { role: 'admin' }], ['agent.key', { role: 'admin' }], ['script.save', { business: 'zillions', situations: 'A: b' }], ['onboarding.tag', { staff: u }], ['meeting.deck', { op: 'rebuild' }],
  ['hire.add', { business: 'zillions', role: 'sales', name: 'X', email: 'x@example.test' }], ['growth.target', { business: 'zillions', name: 'A site', kind: 'directory', steps: 'Go there and add it.' }],
  ['growth.post', { business: 'zillions', code: 'one-shirt-answer', skip: true }]];
for (const who of ROLES.filter((r) => r !== 'owner')) {
  const { ctx } = await signIn(browser, who);
  for (const [a, p] of OWNER) { const r = await actAs(ctx, a, p); check(`${who} may not ${a}`, !r.ok, JSON.stringify(r)); }
  if (who !== 'admin') for (const [a, p] of ADMIN) { const r = await actAs(ctx, a, p); check(`${who} may not ${a}`, !r.ok, JSON.stringify(r)); }
  // a business this person has no role in, and an item their role does not see
  const mine = who === 'nobody' ? [] : who === 'admin' ? ['zillions', 'cleanguys'] : who === 'service' ? ['cleanguys', 'zillions', 'boook'] : who === 'field' ? ['cleanguys'] : null;
  if (mine) for (const [a, id] of [['todo.close', 'T50'], ['todo.assign', 'T51'], ['lead.status', 'L50'], ['lead.note', 'L50'], ['order.note', 'O50'], ['approval.decide', 'social_post:50']]) {
    const r = await actAs(ctx, a, { business: 'ajar', id, staff_id: u, status: 'won', text: 'x', approve: true }); check(`${who} may not ${a} in Ajar`, !r.ok, JSON.stringify(r)); }
  if (['sales', 'service', 'finance', 'field'].includes(who)) {
    const r = await actAs(ctx, 'todo.close', { business: 'cleanguys', id: 'T24' }); check(`${who} may not close an admin's To do`, !r.ok, JSON.stringify(r));
    const m = await actAs(ctx, 'approval.decide', { business: 'cleanguys', id: 'refund:24', approve: true }); check(`${who} may not decide a refund in the hub`, !m.ok, JSON.stringify(m));
    const un = JSON.stringify(await sql(`select app.portal_unanswered('${accounts[who].id}') as r`)), se = JSON.stringify(await sql(`select app.portal_search('${accounts[who].id}', 'instagram') as r`));
    check(`${who} does not see an admin's approval in Unanswered or Search`, !/Instagram post/.test(un) && !/Instagram post/.test(se));
  }
  if (!['admin', 'finance'].includes(who)) { const t = await (await ctx.request.get(`${BASE}/money`)).text(); check(`${who} sees no earnings`, !/data-testid="earnings"/.test(t)); }
  // the parts added in 0035: the earnings file, other people's devices and views, work for a colleague
  const file = await ctx.request.get(`${BASE}/api/earnings`); check(`${who} may not download the earnings`, file.status() === 403, String(file.status()));
  check(`${who} may not sign out the owner's device`, !(await actAs(ctx, 'device.end', { session: (await sql(`select id from hub.session where staff_id = '${accounts.owner.id}' and revoked_at is null limit 1`))[0].id })).ok);
  if (!['admin', 'nobody'].includes(who)) { const r = await actAs(ctx, 'todo.assign', { business: 'cleanguys', id: 'T20', staff_id: accounts.owner.id }); check(`${who} may not give work to someone else`, !r.ok, JSON.stringify(r)); }
  const week = await (await ctx.request.get(`${BASE}/week`)).text(); if (who !== 'admin') check(`${who} sees no week`, !/data-testid="week-/.test(week));
  await ctx.close();
}
// money is never decided here, the owner's included; a bad payload is refused in words; nobody signed out gets anything
check('the owner cannot decide a refund in the hub either', !(await actAs(ownerS.ctx, 'approval.decide', { business: 'zillions', id: 'refund:14', approve: true })).ok);
check('an unknown action is refused', !(await actAs(ownerS.ctx, 'constructor', {})).ok);
check('a snooze over 7 days is refused', !(await actAs(ownerS.ctx, 'todo.snooze', { business: 'zillions', id: 'T10', until: new Date(Date.now() + 9 * 86400000).toISOString() })).ok);
const out = await browser.newContext({ baseURL: BASE });
check('signed out, the action does nothing', !(await actAs(out, 'todo.close', { business: 'zillions', id: 'T10' })).ok);
for (const p of ['/api/badges', '/api/calls/live', '/api/guide-me', '/api/phone/voice?what=voice_token', '/api/meet/ics', '/api/earnings', '/api/meet/live?room=hub-meeting-2026', ...(process.env.HUB_E2E_APIS ?? '').split(',').filter(Boolean)]) { const r = await out.request.get(BASE + p, { maxRedirects: 0 }); check(`signed out ${p}`, [401, 403, 307].includes(r.status()), String(r.status())); }
check('a write from another site is refused', (await out.request.post(`${BASE}/api/guide-me`, { headers: { origin: 'https://evil.example.test' }, data: {} })).status() === 403);
// the App Review account sees no portal page
const demo = await signIn(browser, 'demo'); await demo.page.goto('/today'); check('the demo account stays out of the portal', new URL(demo.page.url()).pathname === '/no-access', demo.page.url());
const d = await actAs(demo.ctx, 'todo.close', { business: 'zillions', id: 'T10' }); check('the demo account may not act in the portal', !d.ok, JSON.stringify(d));
check('the demo account has a way to sign out', (await demo.page.getByRole('button', { name: 'Sign out' }).count()) > 0);
for (const p of ['/api/badges', '/api/calls/live', '/api/earnings', '/api/meet/ics', '/api/guide-me', '/api/phone/voice?what=voice_token']) { const r = await demo.ctx.request.get(BASE + p); check(`the demo account reads nothing from ${p}`, [401, 403].includes(r.status()), `${r.status()} ${(await r.text()).slice(0, 120)}`); }
await control('/mode?biz=*&to=ok'); await browser.close();
console.log(`${checks} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
