import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';

// HTTP status rule (docs/almash-port/design-rules-reels.md, "HTTP status"): a segment loading.tsx wraps every page
// below it in Suspense, so a notFound() or redirect() there streams in a 200 (a soft 404, a meta-refresh redirect).
// No loading.tsx may sit above a page or layout that can 404 or redirect (the portal's front door redirect lives in
// next.config.ts, a real 307 before routing). A portal's
// require helper in a page is fine where the portal layout (GATES) already sends a visitor away above the boundary.
const APP = new URL('../app', import.meta.url).pathname;
const EXEMPT = /^\/(?!)/; // the hub is one signed-in portal; it keeps the rule with no exemption
const CAN_404_OR_REDIRECT = /\b(notFound|redirect|permanentRedirect)\s*\(/;
const REQUIRE_HELPER = /\brequire[A-Z]\w*\s*\(/;
const GATES: string[] = ['(portal)/layout.tsx'];
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f: string) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const route = (dir: string) => '/' + relative(APP, dir).split('/').filter((s: string) => s && !/^\(.*\)$/.test(s)).join('/');

test('no segment loading.tsx sits above a page that can 404 or redirect', () => {
  const bad: string[] = [];
  for (const l of walk(APP).filter((p: string) => p.endsWith('/loading.tsx'))) {
    const dir = dirname(l);
    if (EXEMPT.test(route(dir))) continue;
    const gated = GATES.some((g: string) => (dir + '/').startsWith(dirname(join(APP, g)) + '/'));
    for (const f of walk(dir).filter((p: string) => /\/(page|layout)\.tsx$/.test(p) && p !== join(dir, 'layout.tsx'))) {
      const text = readFileSync(f, 'utf8');
      if (CAN_404_OR_REDIRECT.test(text) || (!gated && REQUIRE_HELPER.test(text))) bad.push(`${relative(APP, l)} wraps ${relative(APP, f)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('each portal with a skeleton gates sign-in in its layout, above the boundary', () => {
  for (const g of GATES) assert.match(readFileSync(join(APP, g), "utf8"), /\b(redirect|require[A-Z]\w*)\(/, g);
});

test('the public site has no catch-all loading.tsx', () => {
  assert.equal(existsSync(join(APP, 'loading.tsx')) || existsSync(join(APP, '(site)', 'loading.tsx')), false);
});
