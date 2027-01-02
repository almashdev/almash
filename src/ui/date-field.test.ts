import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, allowed, isDay, pickRange, pretty, problem, sameDayIn, typedDay } from './date-field-logic.ts';

test('a typed day reads as the browser date input sends it', () => {
  for (const s of ['2026-11-07', '20261107', '2026/11/7', ' 2026.11.07 ']) assert.equal(typedDay(s), '2026-11-07', s);
  for (const s of ['', '2026-11', '07/11/2026', '2026-02-30', 'Nov 7', '2026-111-7']) assert.equal(typedDay(s), '', s);
  assert.equal(isDay('2028-02-29'), true);
  assert.equal(pretty('2026-11-07'), 'Sat, Nov 7, 2026');
});
test('months step over a year and a short month', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(sameDayIn('2027-01-31', '2027-02'), '2027-02-28');
});
test('min, max and off days', () => {
  const l = { min: '2027-01-05', max: '2027-01-20', disabled: ['2027-01-10'] };
  assert.deepEqual(['2027-01-04', '2027-01-05', '2027-01-10', '2027-01-20', '2027-01-21'].map((d) => allowed(d, l)), [false, true, false, true, false]);
  assert.equal(problem(null, '', l), '');
  assert.equal(problem(null, '2027-01-06', l), '');
  assert.match(problem('tomorrow', '', l), /2026-11-07/);
  assert.equal(problem(null, '2027-01-10', l), 'That date is not available.');
  assert.equal(problem(null, '2027-01-06', l, '2027-01-08'), 'The last day is before the first day.');
  assert.match(problem(null, '2027-01-12', l, '2027-01-08'), /include one/);
});
test('two taps make a range, and it never runs over an off day', () => {
  const l = { disabled: ['2027-01-10'] };
  assert.deepEqual(pickRange({ from: '', to: '' }, 0, '2027-01-05', l), { from: '2027-01-05', to: '', next: 1 });
  assert.deepEqual(pickRange({ from: '2027-01-05', to: '' }, 1, '2027-01-08', l), { from: '2027-01-05', to: '2027-01-08', next: null });
  assert.deepEqual(pickRange({ from: '2027-01-05', to: '' }, 1, '2027-01-05', l), { from: '2027-01-05', to: '2027-01-05', next: null });
  assert.ok(pickRange({ from: '2027-01-05', to: '' }, 1, '2027-01-12', l).refused);
  assert.deepEqual(pickRange({ from: '', to: '' }, 1, '2027-01-08', l), { from: '', to: '2027-01-08', next: 0 });
  // a last day before the first starts again from there
  assert.deepEqual(pickRange({ from: '2027-01-05', to: '' }, 1, '2027-01-02', l), { from: '2027-01-02', to: '', next: 1 });
  // a new first day keeps a last day that still works
  assert.deepEqual(pickRange({ from: '2027-01-05', to: '2027-01-08' }, 0, '2027-01-06', l), { from: '2027-01-06', to: '2027-01-08', next: null });
  assert.deepEqual(pickRange({ from: '2027-01-05', to: '2027-01-08' }, 0, '2027-01-09', l), { from: '2027-01-09', to: '', next: 1 });
});
