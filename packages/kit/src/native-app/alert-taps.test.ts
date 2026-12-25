import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertPath, SAME_TAP_MS, watchAlertTaps, type TapFirebase, type TapNotifications, type TapResponse } from './alert-taps.ts';

const tap = (data?: Record<string, unknown>, payload?: Record<string, unknown>): TapResponse => ({ notification: { request: { content: { data }, trigger: payload ? { type: 'push', payload } : null } } });
function phone(last: TapResponse | null, initial: { data?: Record<string, unknown> } | null = null) {
  let kept = last; const l: { n?: (r: TapResponse) => void; f?: (m: { data?: Record<string, unknown> }) => void } = {};
  const n: TapNotifications = { getLastNotificationResponse: () => kept, clearLastNotificationResponse: () => { kept = null; }, addNotificationResponseReceivedListener: (x) => { l.n = x; return { remove: () => { l.n = undefined; } }; } };
  const f: TapFirebase = { initial: async () => initial, opened: (x) => { l.f = x as typeof l.f; return () => { l.f = undefined; }; } };
  return { n, f, l };
}
test('only a page of the site is opened', () => {
  assert.equal(alertPath({ url: '/account/jobs/1' }), '/account/jobs/1');
  for (const url of ['//evil.test', '/\\evil.test', 'https://evil.test', '', 5, undefined]) assert.equal(alertPath({ url }), null);
  assert.equal(alertPath(null), null);
});
test('the tap that started the app opens its page once, though both packages report it', async () => {
  const p = phone(tap(undefined, { url: '/a' }), { data: { url: '/a' } }); const open: string[] = [];
  const stop = watchAlertTaps(p.n, p.f, (x) => open.push(x), () => 1000);
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(open, ['/a']);
  stop();
  // signed in again, or unlocked: the old tap is not followed a second time
  const again: string[] = []; watchAlertTaps(p.n, null, (x) => again.push(x));
  assert.deepEqual(again, []);
});
test('later taps open theirs, the same page again after a moment, and nothing once stopped', () => {
  let t = 0; const p = phone(null); const open: string[] = [];
  const stop = watchAlertTaps(p.n, p.f, (x) => open.push(x), () => t);
  p.l.n!(tap({ url: '/a' })); p.l.f!({ data: { url: '/a' } }); p.l.f!({ data: { url: '/b' } });
  t = SAME_TAP_MS; p.l.n!(tap({ url: '/b' }));
  p.l.n!(tap({ url: 'https://evil.test' }));
  assert.deepEqual(open, ['/a', '/b', '/b']);
  stop(); assert.equal(p.l.n, undefined); assert.equal(p.l.f, undefined);
});
