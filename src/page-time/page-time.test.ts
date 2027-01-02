import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { routePattern, watchPages, type PageTime } from './index.ts';

const ROUTES = { staticRoutes: [{ page: '/staff/leads', regex: '^/staff/leads(?:/)?$' }], dynamicRoutes: [{ page: '/staff/leads/[id]', regex: '^/staff/leads/([^/]+?)(?:/)?$' }] };

test('a path becomes its pattern, and an unknown one keeps no name or number', () => {
  const p = routePattern([...ROUTES.staticRoutes, ...ROUTES.dynamicRoutes]);
  assert.equal(p('/staff/leads'), '/staff/leads');
  assert.equal(p('/staff/leads/ann-example'), '/staff/leads/[id]');
  assert.equal(p('/staff/clients/ann-example/notes'), '/staff/clients/[...]');
  assert.equal(p('/staff/7f3a'), '/staff/[id]');
});

test('only pages a person opens are timed, and they are written in one batch without the search', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'page-time-')), 'routes.json');
  writeFileSync(file, JSON.stringify(ROUTES));
  const saved: PageTime[][] = [];
  let wrote = () => {};
  const first = new Promise<void>((r) => { wrote = r; });
  watchPages({ save: async (rows) => { saved.push(rows); wrote(); }, every: 300, manifest: file });
  watchPages({ save: async () => { throw new Error('a second start must do nothing'); }, every: 300 });
  const server = createServer((req, res) => {
    if (req.url === '/staff/moved') { res.writeHead(307, { location: '/' }); res.end(); return; }
    res.setHeader('content-type', req.url?.startsWith('/staff/file') ? 'application/pdf' : 'text/html; charset=utf-8');
    setTimeout(() => res.end('ok'), req.url?.startsWith('/staff/leads/') ? 60 : 0);
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, get = (p: string, init?: RequestInit) => fetch(at + p, { redirect: 'manual', ...init }).then((r) => r.text());
  await Promise.all([get('/staff/leads/42?q=ann'), get('/staff/leads', { headers: { 'next-router-prefetch': '1' } }), get('/staff/leads', { method: 'POST' }), get('/staff/moved'), get('/staff/file.pdf'), get('/'), get('/staffing')]);
  await first;
  server.close();
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0]!.map((r) => r.route), ['/staff/leads/[id]']);
  assert.ok(saved[0]![0]!.ms >= 50 && saved[0]![0]!.ms < 5000);
});
