import { choices, picked, plainIssue } from './choices.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { backTo, bizHref } from './links.ts';
import { snoozeUntil } from './snooze.ts';
import { byHeat, chunks, isCold, needsNow, todayLead } from './needs.ts';
import { findPages, navGroups } from './nav.ts';
import { earningsSheet, pace } from './earnings.ts';
import { deviceName } from './device.ts';
import { cleanRows } from '../server/live.ts';

// REQ-116: what running the hub as every role found, and the pure parts of what was built from it.
const APP = new URL('../../', import.meta.url).pathname;
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : []; });
const read = (p: string) => readFileSync(join(APP, p), 'utf8');

test('a business link stays on that business, whatever its data says', () => {
  const site = 'https://ajar.example.test';
  assert.equal(bizHref(site, '/staff/leads/1'), `${site}/staff/leads/1`);
  assert.equal(bizHref(site, `${site}/x`), `${site}/x`);
  for (const bad of ['javascript:alert(1)', '//evil.example.test', '/\\evil.example.test', 'https://ajar.example.test.evil.test/', null, 7]) assert.equal(bizHref(site, bad), `${site}/`);
});

test('a live list keeps only records with an id', () => {
  assert.deepEqual(cleanRows('none', 'https://a.test'), []);
  assert.deepEqual(cleanRows([null, 3, { id: null }, { id: 'a', url: '/x' }], 'https://a.test'), [{ id: 'a', url: 'https://a.test/x' }]);
});

test('no pop-up button sits inside a paragraph (a dialog there breaks the page when React takes over)', () => {
  for (const p of files(join(APP, 'app'))) for (const m of readFileSync(p, 'utf8').matchAll(/<p[\s>](?:(?!<\/p>)[\s\S])*?<Act[\s>]/g)) assert.fail(`${p}: ${m[0].slice(0, 80)}`);
});

test('pages people leave open refresh by themselves', () => {
  for (const p of ['today', 'waiting', 'inbox', 'todos', 'alerts', 'leads', 'orders', 'activity', 'unanswered', 'visitors']) assert.match(read(`app/(portal)/(skeleton)/${p}/page.tsx`), /<LiveRefresh/, p);
});

test('snooze: mornings are 9:00 in Toronto in winter and in summer, and never past 7 days', () => {
  assert.equal(snoozeUntil('tomorrow', new Date('2026-12-24T20:00:00Z')), '2026-12-25T14:00:00.000Z');
  assert.equal(snoozeUntil('tomorrow', new Date('2026-07-01T20:00:00Z')), '2026-07-02T13:00:00.000Z');
  // late evening in Toronto is already the next day in UTC
  assert.equal(snoozeUntil('tomorrow', new Date('2026-12-25T03:00:00Z')), '2026-12-25T14:00:00.000Z');
  const now = new Date('2026-12-24T05:30:00Z');
  assert.ok(Date.parse(snoozeUntil('6d', now)) - now.getTime() < 7 * 86_400_000);
});

test('what needs me now: late and urgent first; a colleague\'s work, seen alerts and news stay out', () => {
  const now = Date.parse('2026-12-24T12:00:00Z'), at = '2026-12-24T10:00:00Z';
  const w = (o: object) => ({ type: 'todo' as const, business: 'ajar', business_name: 'Ajar', id: 'x', title: 't', rank: 2, due_at: null, url: '/', at, mine: false, assignee_name: null, seen: null, ...o });
  const list = needsNow([w({ id: 'soon' }), w({ id: 'later', rank: 3 }), w({ id: 'late', rank: 1, due_at: '2026-12-24T07:00:00Z' }), w({ id: 'theirs', rank: 1, assignee_name: 'Kai' }), w({ id: 'alert', type: 'alert', rank: 1, seen: false }), w({ id: 'seen', type: 'alert', rank: 1, seen: true })],
    [{ business: 'ajar', business_name: 'Ajar', id: 'refund:1', kind: 'refund', title: 'r', url: '/', raised_at: at, due_at: null, can_decide: false, money: true }], now);
  assert.deepEqual(list.map((x) => x.id), ['late', 'alert', 'refund:1', 'soon']);
  assert.equal(list[0]!.why, 'Urgent To do, 5 h late');
  assert.equal(list[2]!.can_approve, false);
});

test('a cold lead is open and unspoken to for the set hours', () => {
  const now = Date.parse('2026-12-24T12:00:00Z');
  assert.equal(isCold({ status: 'new', created_at: '2026-12-20T12:00:00Z', last_contact_at: null }, 48, now), true);
  assert.equal(isCold({ status: 'new', created_at: '2026-12-20T12:00:00Z', last_contact_at: '2026-12-24T01:00:00Z' }, 48, now), false);
  assert.equal(isCold({ status: 'won', created_at: '2026-12-01T12:00:00Z', last_contact_at: null }, 48, now), false);
});

test('a big queue is sent in parts that lose nothing', () => {
  const xs = Array.from({ length: 501 }, (_, i) => i);
  assert.deepEqual(chunks(xs, 50).flat(), xs);
  assert.equal(chunks(xs, 50).length, 11);
  assert.match(read('components/ApprovalQueue.tsx'), /chunks\(items, 50\)/);
});

test('every portal page is in the menu for the owner, and a person without rights sees none of the owner\'s pages', () => {
  const all = navGroups({ owner: true, admin: true, money: true, growth: true }).flatMap((g) => g.items.map((i) => i.href));
  const pages = files(join(APP, 'app/(portal)')).filter((p) => p.endsWith('page.tsx')).map((p) => p.replace(/.*\(portal\)/, '').replace(/\/\([a-z]+\)/g, '').replace('/page.tsx', '')).filter((p) => p.split('/').length === 2);
  assert.deepEqual(pages.filter((p) => !all.includes(p)), []);
  const few = navGroups({ owner: false, admin: false, money: false, growth: false }).flatMap((g) => g.items.map((i) => i.href));
  for (const p of ['/staff', '/audit', '/money', '/week', '/hiring', '/growth']) assert.ok(!few.includes(p), p);
  assert.equal(findPages(navGroups({ owner: true, admin: true, money: true, growth: true }).flatMap((g) => g.items), 'approve')[0]!.href, '/inbox');
});

test('goals say reached, on pace or behind', () => {
  assert.equal(pace({ net_cents: 10, goal_cents: null, pace_cents: 0 }), null);
  assert.deepEqual(pace({ net_cents: 50, goal_cents: 100, pace_cents: 120 }), { percent: 50, text: 'on pace' });
  assert.equal(pace({ net_cents: 50, goal_cents: 100, pace_cents: 80 })!.text, 'behind');
  assert.equal(pace({ net_cents: 100, goal_cents: 100, pace_cents: 80 })!.text, 'reached');
});

test('the earnings file holds amounts and business names only, and no cell runs as a formula', () => {
  assert.equal(earningsSheet([{ business_name: '=HYPERLINK("x")', currency: 'CAD', series: [['2026-12-01', 1250], ['2026-12-02', -5]] }]),
    'Day,Business,Currency,Net\r\n2026-12-02,"\'=HYPERLINK(""x"")",CAD,-0.05\r\n2026-12-01,"\'=HYPERLINK(""x"")",CAD,12.50\r\n');
  assert.match(read('app/api/earnings/route.ts'), /if \(!s\.is_owner\) return new NextResponse\([^)]*status: 403/);
});

test('a device has a plain name', () => {
  assert.equal(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari on iPhone');
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0'), 'Edge on Windows');
  assert.equal(deviceName(null), 'A browser');
});

test('the demo account is shut out of the portal by default: only sign-in, sign-out, SSO and No access ask for any session', () => {
  const all = [...files(join(APP, 'app'))].concat(readdirSync(join(APP, 'app/api'), { recursive: true }).filter((f) => String(f).endsWith('.ts')).map((f) => join(APP, 'app/api', String(f))), [join(APP, 'app/actions.ts'), join(APP, 'app/sso/authorize/route.ts')]);
  const users = all.filter((p) => /getAnySession/.test(readFileSync(p, 'utf8'))).map((p) => p.replace(join(APP, 'app/'), '')).sort();
  assert.deepEqual(users, ['no-access/page.tsx', 'sign-in/page.tsx', 'sign-in/second-factor/page.tsx', 'sso/authorize/route.ts']);
  assert.match(read('lib/server/session.ts'), /return s && !s\.is_demo \? s : null/);
});

test('a drop-down never looks chosen when it is not', () => {
  const two: Array<[string, string]> = [['a', 'A'], ['b', 'B']];
  assert.deepEqual(choices(two, true, '')[0], ['', 'Choose']);
  assert.deepEqual(choices(two, true, 'a'), two);
  assert.deepEqual(choices(two, false, 'a')[0], ['', 'None']);
  assert.deepEqual(choices([['', 'Automatic'], ...two], false, ''), [['', 'Automatic'], ...two], 'its own empty option is not doubled');
});

test('one business and role choice becomes the two fields of the action', () => {
  assert.deepEqual(picked({ pick: 'zillions:sales', name: 'X' }), { pick: 'zillions:sales', name: 'X', business: 'zillions', role: 'sales' });
  assert.equal(picked({ pick: 'zillions:sales' }, 'grant_role').grant_role, 'sales');
  assert.equal(picked({ business: 'ajar', role: 'admin' }).business, 'ajar');
  assert.equal(picked(null).business, undefined);
});

test('sign-in returns to the page that was opened, without the words of a search', () => {
  assert.equal(backTo('/leads', new URLSearchParams('who=cold&q=Avery&_rsc=1x')), '/leads?who=cold');
  assert.equal(backTo('/week', new URLSearchParams()), '/week');
});

test('a form error is in plain words, and a rule\'s own sentence stays', () => {
  assert.equal(plainIssue('invalid_value', 'Invalid option: expected one of "remote"|"hybrid"'), 'Choose one from the list.');
  assert.equal(plainIssue('custom', 'Say why it is declined.'), 'Say why it is declined.');
});

test('the finder puts the page of that very name first', () => {
  const items = navGroups({ owner: true, admin: true, money: true, growth: true }).flatMap((g) => g.items);
  assert.equal(findPages(items, 'staff')[0]!.href, '/staff');
});

test('the line under the greeting says what waits, also when nothing does or a business is not updating', () => {
  assert.equal(todayLead({ waiting: 0, approvals: 0, more: false, stale: [] }), 'Nothing is waiting for you.');
  assert.equal(todayLead({ waiting: 1, approvals: 2, more: true, stale: [] }), '1 person is waiting for a reply, 2 to approve.');
  assert.equal(todayLead({ waiting: 0, approvals: 0, more: true, stale: ['Boook'] }), 'Some work below needs you. Boook is not updating.');
  assert.equal(todayLead({ waiting: 3, approvals: 0, more: false, stale: ['Boook', 'Ajar'] }), '3 people are waiting for a reply. 2 businesses are not updating.');
});

test('leads: the hottest of each brand first, whatever its scale, then who waits longest', () => {
  const l = (business: string, id: string, heat: number | null, day: number, more = {}) => ({ business, id, heat, status: 'new', created_at: `2026-12-${day}T12:00:00Z`, last_contact_at: null, ...more });
  const rows = byHeat([l('a', 'a-warm', 40, 20), l('a', 'a-top', 90, 20), l('b', 'b-top', 200, 22), l('b', 'b-cool', 50, 20), l('b', 'b-again', 200, 21), l('c', 'c-cool', 15, 20), l('d', 'd-none', null, 10),
    l('a', 'a-won', 100, 12, { status: 'won' }), l('a', 'a-lost', null, 13, { status: 'lost' })]);
  assert.deepEqual(rows.map((r) => r.id), ['a-top', 'b-again', 'b-top', 'a-warm', 'b-cool', 'c-cool', 'd-none', 'a-lost', 'a-won']);
  assert.deepEqual(rows.map((r) => r.warmth), ['Hot', 'Hot', 'Hot', 'Warm', null, null, null, null, null], 'a closed lead is never hot, and a lone cool one is not either');
  assert.equal(byHeat([l('a', 'x', 1, 20, { last_contact_at: 'not a date' })])[0]!.warmth, null);
});
