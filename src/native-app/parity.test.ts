import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkParity, routeOf, SHELL_PATTERNS } from './parity.ts';

test('routes drop groups and skip api', () => {
  assert.equal(routeOf('(site)/guides/[slug]/page.tsx'), '/guides/[slug]');
  assert.equal(routeOf('page.tsx'), '/');
  assert.equal(routeOf('api/health/page.tsx'), null);
  assert.equal(routeOf('admin/layout.tsx'), null);
});
test('parity lists gaps', () => {
  const r = checkParity(['/', '/a', '/b'], { '/': 'Home', '/a': 'none: redirect to home', '/gone': 'none: removed page kept here', '/b': 'Missing' }, (n) => n === 'Home', []);
  assert.deepEqual(r.unmapped, []);
  assert.deepEqual(r.stale, ['/gone']);
  assert.deepEqual(r.missingScreens, ['/b -> Missing']);
});
test('a short none reason is refused', () => {
  const r = checkParity(['/a'], { '/a': 'none: x' }, () => true, []);
  assert.equal(r.missingScreens.length, 1);
});
test('shell patterns', () => {
  assert.ok(SHELL_PATTERNS.some((p) => p.test('import { WebView } from "react-native-webview"')));
});
