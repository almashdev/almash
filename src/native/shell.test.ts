import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockDue, nativeShell, UNLOCK_AFTER_MS } from './shell.ts';

// The store app shell, one copy for every brand: the site tells the app from a browser by the user agent token the
// shell adds, takes a link that opened the app only when it is a page of this site, and serves the universal links and
// app links files once the store ids are set. The names and ids here are placeholders.
const s = nativeShell({ uaName: 'DemoApp', appId: 'test.demo.app', hosts: ['demo.example.test', 'www.demo.example.test'], excludePaths: ['/feeds/*'] });
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DemoApp/1 ios';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36 DemoApp/2 android';

test('the config is checked', () => {
  assert.throws(() => nativeShell({ uaName: 'Bad App', appId: 'x', hosts: [] }));
  assert.equal(s.APP_UA, 'DemoApp/');
  assert.equal(s.APP_ID, 'test.demo.app');
});

test('the app shell by its user agent token; browsers and other brands are not', () => {
  assert.deepEqual(s.appShellOf(IOS), { version: 1, platform: 'ios' });
  assert.deepEqual(s.appShellOf(ANDROID), { version: 2, platform: 'android' });
  for (const ua of ['Mozilla/5.0 (iPhone) Safari/605.1', 'DemoApp/x ios', 'DemoApp/1 windows', 'OtherApp/1 ios', '', null, undefined]) assert.equal(s.isAppShell(ua), false, String(ua));
});

test('the root layout script marks <html> in the app only', () => {
  const run = (ua: string) => {
    const attrs: Record<string, string> = {};
    new Function('navigator', 'document', s.SHELL_MARK_SCRIPT)({ userAgent: ua }, { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; } } });
    return attrs;
  };
  assert.deepEqual(run(IOS), { 'data-shell': 'app', 'data-platform': 'ios' });
  assert.deepEqual(run(ANDROID), { 'data-shell': 'app', 'data-platform': 'android' });
  assert.deepEqual(run('Mozilla/5.0 Chrome/141'), {});
});

test('a link that opened the app: pages of this site only', () => {
  assert.equal(s.appPathOf('https://demo.example.test/account/x?y=1#z'), '/account/x?y=1#z');
  assert.equal(s.appPathOf('https://www.demo.example.test/auth/callback?t=a'), '/auth/callback?t=a');
  assert.equal(s.appPathOf('/staff/field'), '/staff/field');
  for (const bad of ['https://evil.example.test/account', 'http://demo.example.test/account', 'javascript:alert(1)', '//evil.example.test/x', '/\\evil', 'https://user:pw@demo.example.test/', '/a b', '', null, 'not a url'])
    assert.equal(s.appPathOf(bad), null, String(bad));
  assert.equal(s.appPathOf('https://other.example.test/x', ['other.example.test']), '/x');
});

test('universal links: only with a Team ID; every page but files and feeds; shared passwords', () => {
  assert.equal(s.appleAppSiteAssociation(undefined), null);
  assert.equal(s.appleAppSiteAssociation('short'), null);
  const a = s.appleAppSiteAssociation('abcde12345') as { applinks: { details: Array<{ appIDs: string[]; components: Array<Record<string, unknown>> }> }; webcredentials: { apps: string[] } };
  assert.deepEqual(a.applinks.details[0]!.appIDs, ['ABCDE12345.test.demo.app']);
  assert.deepEqual(a.webcredentials.apps, ['ABCDE12345.test.demo.app']);
  const c = a.applinks.details[0]!.components;
  assert.deepEqual(c.at(-1), { '/': '/*' });
  assert.ok(c.some((x) => x['/'] === '/api/*' && x.exclude === true));
  assert.ok(c.some((x) => x['/'] === '/feeds/*' && x.exclude === true), 'brand paths stay out');
});

test('app links: only with well-formed fingerprints, deduplicated', () => {
  const fp = Array.from({ length: 32 }, (_, i) => (i * 7 % 256).toString(16).padStart(2, '0')).join(':');
  assert.equal(s.androidAssetLinks(''), null);
  assert.equal(s.androidAssetLinks('AB:CD'), null);
  const l = s.androidAssetLinks(`${fp}, ${fp.toUpperCase()}`) as Array<{ target: { package_name: string; sha256_cert_fingerprints: string[] } }>;
  assert.equal(l[0]!.target.package_name, 'test.demo.app');
  assert.deepEqual(l[0]!.target.sha256_cert_fingerprints, [fp.toUpperCase()]);
});

test('unlock again after time away', () => {
  assert.equal(lockDue(null, 1e9), false);
  assert.equal(lockDue(0, UNLOCK_AFTER_MS - 1), false);
  assert.equal(lockDue(0, UNLOCK_AFTER_MS), true);
});
