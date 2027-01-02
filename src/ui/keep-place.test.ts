import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';
import { MOVES, SAID, about, keepsPlace, movesOn, pageRefuses } from './keep-place.ts';

it('a sent form keeps its place, unless the page has something to say or is another page (REQ-135)', () => {
  const sent = { path: '/staff/turnovers/1', y: 494, at: 1000 }, now = { path: sent.path, y: 129, at: 1070, news: false };
  assert.equal(keepsPlace(sent, now), true);
  assert.equal(keepsPlace(sent, { ...now, news: true }), false);
  assert.equal(keepsPlace(sent, { ...now, path: '/staff' }), false);
  assert.equal(keepsPlace(sent, { ...now, y: 600 }), false);
  assert.equal(keepsPlace(sent, { ...now, at: 12_000 }), false);
  assert.equal(keepsPlace(null, now), false);
});

it('the same refusal twice in a row counts each time when the address says so (REQ-135)', () => {
  for (const s of ['?error=1', '?a=1&problem=x', '?ok=0', '?ok=0&m=Choose']) assert.equal(pageRefuses(s), true, s);
  for (const s of ['', '?ok=1&m=Saved', '?ok=01', '?book=0', '?tab=error']) assert.equal(pageRefuses(s), false, s);
});

it('typed words go back only into the form of the same record, and a one-time value does not hide it (REQ-135)', () => {
  const row = (id: string, once: string) => [{ name: '$ACTION_ID_1', value: '' }, { name: 'order_id', value: id }, { name: 'once', value: once }, { name: 'back', value: '/x?error=1' }];
  assert.equal(about(row('7', 'a')), about(row('7', 'b')));
  assert.notEqual(about(row('7', 'a')), about(row('8', 'a')));
  assert.equal(about([{ name: 'paid', value: '1' }, { name: 'itemId', value: '4' }]), 'itemId=4');
});

it('the count of a list is no answer: a new row does not send the page to its top', () => {
  assert.match(SAID, /:not\(\.lt__n\)/);
  assert.match(readFileSync(new URL('../list/ListTools.tsx', import.meta.url), 'utf8'), /className="lt__n" role="status"/);
});

it('a person who types in the next field, or tabs on, is not pulled back to the button before; a tick in a list is no move', () => {
  for (const [tag, type] of [['INPUT', 'text'], ['INPUT', 'email'], ['INPUT', 'number'], ['TEXTAREA', 'textarea']]) assert.equal(movesOn(tag, type), true, type);
  for (const [tag, type] of [['INPUT', 'checkbox'], ['INPUT', 'radio'], ['SELECT', 'select-one']]) assert.equal(movesOn(tag, type), false, type);
  for (const k of ['Tab', 'PageUp', 'ArrowUp', 'Home']) assert.match(k, MOVES);
  for (const k of ['a', 'Enter', ' ']) assert.doesNotMatch(k, MOVES);
});
