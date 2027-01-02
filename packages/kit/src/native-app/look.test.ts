import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buttonRows, iconFor, nextAction } from './look.ts';
import type { Block } from './view.ts';

const button = (label: string): Block => ({ t: 'button', label, to: '/x' });

test('two short buttons share a line, a long one and a third stand alone', () => {
  const page = [button('Call'), button('Directions'), button('Edit'), button('Send the agreement again'), button('Back')];
  assert.deepEqual(buttonRows(page).map((r) => r.length), [2, 1, 1, 1]);
  assert.deepEqual(buttonRows(page).flat(), page);
});
test('large text keeps one button on a line', () => {
  assert.deepEqual(buttonRows([button('Call'), button('Edit')], true).map((r) => r.length), [1, 1]);
});
test('the icon comes from the words', () => {
  assert.equal(iconFor('Owed by clients', 'chart'), 'money');
  assert.equal(iconFor('Leads today', 'chart'), 'people');
  assert.equal(iconFor('No bookings yet', 'folder'), 'calendar');
  assert.equal(iconFor('Nothing here yet', 'folder'), 'folder');
  assert.equal(iconFor('Rating', 'chart'), 'chart');
});
test('an empty page offers its primary button, else an action that makes something', () => {
  assert.equal(nextAction({ blocks: [], bar: [{ key: 'primary', label: 'Book', to: '/book' }] })?.label, 'Book');
  assert.equal(nextAction({ blocks: [], pull: [{ id: 'f', label: 'Filter', to: '/f' }, { id: 'n', label: 'New lead', to: '/n' }] })?.label, 'New lead');
  assert.equal(nextAction({ blocks: [], pull: [{ id: 'f', label: 'Filter', to: '/f' }] }), undefined);
  assert.equal(nextAction({ blocks: [button('Add')], pull: [{ id: 'n', label: 'New', to: '/n' }] }), undefined);
});
test('a button that destroys something never shares a line', () => {
  const remove: Block = { t: 'button', label: 'Delete', act: { act: 'delete', label: 'Delete', kind: 'danger' } };
  assert.deepEqual(buttonRows([button('Edit'), remove, button('Back')]).map((r) => r.length), [1, 1, 1]);
});
test('only labels of up to 12 letters pair', () => {
  assert.equal(buttonRows([button('Twelve chars'), button('Call')]).length, 1);
  assert.equal(buttonRows([button('Thirteen char'), button('Call')]).length, 2);
});
test('a date is a date, an update is not', () => {
  assert.equal(iconFor('Move date', 'chart'), 'calendar');
  assert.equal(iconFor('Updates', 'chart'), 'chart');
});
test('a primary button that makes nothing is not offered on an empty page', () => {
  assert.equal(nextAction({ blocks: [], bar: [{ key: 'primary', label: 'Export', to: '/e' }] }), undefined);
});
