import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayName, monthName, planSummary, postActions, socialDecideInput } from './model.ts';

const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
const ID = '0b6d3f2e-1c4a-4b8e-9f00-123456789abc';

test('summary counts states and the format mix', () => {
  assert.equal(planSummary({ counts: { draft: 3, approved: 9 }, formats: { photo: 4, video: 8 } }), '3 to approve · 9 approved · 0 posted · 4 photo, 8 video');
  assert.equal(planSummary({ counts: {}, formats: {} }), '0 to approve · 0 approved · 0 posted');
});
test('a posted post has no action; an approved one can be marked posted', () => {
  assert.deepEqual(postActions('posted'), []);
  assert.ok(postActions('approved').includes('posted'));
  assert.ok(!postActions('draft').includes('posted'));
});
test('dates read in plain words', () => {
  assert.equal(monthName('2027-03-01'), 'March 2027');
  assert.match(dayName('2027-03-01'), /Mar/);
});
test('the form input is checked before the database', () => {
  assert.deepEqual(socialDecideInput(form({ id: ID, do: 'approve' })), { ok: true, value: { id: ID, do: 'approve' } });
  assert.equal(socialDecideInput(form({ id: 'x', do: 'approve' })).ok, false);
  assert.equal(socialDecideInput(form({ id: ID, do: 'delete' })).ok, false);
  assert.equal(socialDecideInput(form({ id: ID, do: 'save', caption: 'short' })).ok, false);
  assert.equal(socialDecideInput(form({ id: ID, do: 'posted', url: 'http://x' })).ok, false);
  assert.deepEqual(socialDecideInput(form({ id: ID, do: 'posted', url: '' })), { ok: true, value: { id: ID, do: 'posted' } });
});
