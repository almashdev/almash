import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCheck, gate, needsCheck, safeNext, startSso, type BizStaffSession } from './business.ts';

// 6.5 "Keeping it honest" and the Done-when: hub down, a signed-in staff member keeps working for 30 minutes and
// cannot refund; a check answering inactive ends the session; a role change replaces the role.
const T = 1_794_500_000;
const s0: BizStaffSession = { sid: 's', staff_id: 'p', role: 'finance', functions: ['refunds'], aal: 'aal2', sfa: T, mv: 7, checked_at: T, hub_down_since: null, exp: T + 43200 };
const roles = ['admin', 'finance', 'support'];

test('the flow starts with a random state and nonce and the hub authorize address', () => {
  const a = startSso('zillions'); const b = startSso('zillions');
  assert.notEqual(a.state, b.state); assert.notEqual(a.nonce, b.nonce);
  assert.match(a.url, /^https:\/\/hub\.almash\.ca\/sso\/authorize\?biz=zillions&state=[\w-]{32}&nonce=[\w-]{32}$/);
});
test('return paths are relative on this site only', () => {
  assert.equal(safeNext('/staff/orders/7?tab=x'), '/staff/orders/7?tab=x');
  for (const bad of ['https://evil.example.test', '//evil.example.test', '/\\evil', 'javascript:alert(1)', '', null]) assert.equal(safeNext(bad), '/staff');
});
test('a check every 5 minutes', () => {
  assert.equal(needsCheck(s0, T + 299), false);
  assert.equal(needsCheck(s0, T + 300), true);
});
test('active: false ends the session at once', () => {
  assert.equal(applyCheck(s0, T + 300, { active: false }, roles), null);
});
test('a changed mv replaces the role; an unknown role ends it', () => {
  const s = applyCheck(s0, T + 300, { active: true, role: 'support', functions: [], mv: 8, sfa: T }, roles)!;
  assert.equal(s.role, 'support'); assert.deepEqual(s.functions, []); assert.equal(s.mv, 8);
  assert.equal(applyCheck(s0, T + 300, { active: true, role: 'ghost', mv: 9 }, roles), null);
});
test('hub unreachable: works for 30 minutes past the last good check, read-only for money, then ends', () => {
  const s = applyCheck(s0, T + 300, 'unreachable', roles)!;
  assert.ok(s);
  assert.deepEqual(gate(s, T + 600, {}), { ok: true });
  const money = gate(s, T + 600, { money: true });
  assert.equal(money.ok, false);
  assert.equal(!money.ok && money.message, 'Sign-in service is unavailable; try again shortly');
  assert.ok(applyCheck(s, T + 1800, 'unreachable', roles));
  assert.equal(applyCheck(s, T + 1801, 'unreachable', roles), null);
  assert.equal(gate(s, T + 1801, {}).ok, false);
});
test('money needs a second factor within 15 minutes, else step-up', () => {
  assert.deepEqual(gate(s0, T + 899, { money: true }), { ok: true });
  const g = gate({ ...s0, checked_at: T + 900 }, T + 901, { money: true });
  assert.equal(!g.ok && g.code, 'step_up');
});
test('a revoked sid (pushed by the hub) ends access on the next request', () => {
  const g = gate(s0, T + 10, {}, true);
  assert.equal(!g.ok && g.code, 'revoked');
});
test('an aal1 session is never let through', () => {
  assert.equal(gate({ ...s0, aal: 'aal1' }, T + 1, {}).ok, false);
});
