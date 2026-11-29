import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// The code half of the November 2026 security audit (hub/docs/security/audit-2026-11.md); the database half is
// db/tests/15_security_audit.sql.
const HUB = new URL('../../', import.meta.url).pathname;
const REPO = join(HUB, '..');
const read = (p: string, root = HUB) => readFileSync(join(root, p), 'utf8');
function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(join(HUB, dir))) {
    const p = join(dir, f);
    if (statSync(join(HUB, p)).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts')) out.push(p);
  }
  return out;
}
const SRC = walk('src');

test('checklist 11: Caddy believes only CF-Connecting-IP and writes it for the app', () => {
  const caddy = read('infra/caddy/Caddyfile', REPO);
  assert.match(caddy, /client_ip_headers CF-Connecting-IP\n/);
  assert.match(caddy, /header_up CF-Connecting-IP \{client_ip\}/);
  for (const f of SRC) assert.doesNotMatch(read(f).toLowerCase(), /get\('(x-forwarded-for|x-real-ip)'\)/, f);
});

test('checklist 10: Caddy writes X-Forwarded-Host itself', () => {
  assert.match(read('infra/caddy/Caddyfile', REPO), /header_up X-Forwarded-Host \{host\}/);
});

test('public keys are read at run time: no NEXT_PUBLIC_ value in the hub', () => {
  for (const f of SRC) assert.doesNotMatch(read(f), /process\.env\.NEXT_PUBLIC_/, f);
});

test('a brand read-only key is opened for its own card only and used for one GET, no redirects', () => {
  const s = read('src/lib/server/cards.ts');
  assert.match(s, /open\(env\.keyEnc\(\), Buffer\.from\(k\.secret_enc, 'base64'\), `card-key:\$\{row\.slug\}`\)/);
  const fetchCall = s.slice(s.indexOf('await fetch(row.summary_url'), s.indexOf('const text = await r.text()'));
  assert.match(fetchCall, /redirect: 'error'/);
  assert.doesNotMatch(fetchCall, /method:/, 'a bearer card only reads');
  assert.match(s, /text\.length > 65_536/);
});

test('every hub internal route checks the signature before it reads the body', () => {
  for (const f of SRC.filter((x) => x.startsWith('src/app/internal/v1/'))) {
    const s = read(f);
    assert.match(s, /const r = await signed(Json|Get)\(req\);\n\s+if \(!r\.ok\) return r\.res;/, f);
  }
});
