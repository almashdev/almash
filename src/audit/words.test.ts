import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditQuiet, auditWho, auditWords } from './index.ts';
test('the audit log reads as words, never as a code or an id', () => {
  const id = '33333333-3333-4333-8333-333333333333';
  assert.deepEqual(auditWords('staff_do', 'quote_send'), { what: 'Quote sent', on: '' });
  assert.deepEqual(auditWords('sign_in', id), { what: 'Signed in', on: '' });
  assert.equal(auditWords('job_day', 'x', { job_day: 'Day of a job changed' }).what, 'Day of a job changed');
  assert.equal(auditWho(id), 'No longer here');
  assert.ok(auditQuiet('staff_do', 'release_seen_mark') && !auditQuiet('staff_do', 'quote_send'));
});
