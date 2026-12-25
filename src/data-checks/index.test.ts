import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detailCount, hasBlocking, issueLines, readIssues } from './index.ts';

test('readIssues keeps well formed rows and defaults the severity to warning', () => {
  const got = readIssues([{ key: 'a', message: 'Phone not valid.', fix: 'Add the area code.', severity: 'odd', label: 'Phone' }, { nope: 1 }, null]);
  assert.deepEqual(got, [{ key: 'a', severity: 'warning', label: 'Phone', message: 'Phone not valid.', fix: 'Add the area code.', fingerprint: undefined }]);
  assert.deepEqual(readIssues(undefined), []);
});
test('blocking, count and lines', () => {
  const i = readIssues([{ key: 'a', severity: 'blocking', label: 'x', message: 'M.', fix: 'F.' }]);
  assert.equal(hasBlocking(i), true);
  assert.equal(detailCount(1), '1 detail');
  assert.equal(detailCount(2), '2 details');
  assert.equal(issueLines(i), 'M. F.');
});
