import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errorReport, MAX_REPORTS } from './report-error.ts';
import { clientErrorKind } from '../client-error/index.ts';

const at = { path: '/staff/jobs/1f0c2a3e-1111-4222-8333-444455556666?tab=money', version: '1.0.3', platform: 'ios' };
test('REQ-112: an app error is reported once, with its version and no id, query or email', () => {
  const sent = new Set<string>();
  const r = errorReport(new Error('x is not a function'), at, sent)!;
  assert.equal(r.message, 'App 1.0.3 ios: x is not a function');
  assert.equal(r.path, '/app/staff/jobs/:id');
  assert.equal(errorReport(new Error('x is not a function'), at, sent), null);
  for (let i = 0; i < 20; i++) errorReport(new Error(`e${i}`), at, sent);
  assert.equal(sent.size, MAX_REPORTS);
  assert.equal(errorReport(undefined, at, new Set())!.message, 'App 1.0.3 ios: Unknown error');
  assert.equal(errorReport('no row for kim@example.test 4165550100', at, new Set())!.message, 'App 1.0.3 ios: no row for [email] ***');
});
test('REQ-112: the site counts an app error as a crash and a lost connection as the network', () => {
  const kind = (m: string) => { const r = errorReport(new Error(m), at, new Set())!; return clientErrorKind({ ...r, origin: 'https://shop.example.test' }); };
  assert.equal(kind('x is not a function'), 'crash');
  assert.equal(kind('TypeError: Network request failed (Failed to fetch)'), 'network');
});
