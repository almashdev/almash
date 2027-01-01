import assert from 'node:assert/strict';
import test from 'node:test';
import { afterSent, followSaved } from './fields-saved.ts';

test('after a save the form shows the saved values, never the ones from before, and keeps what is being typed', () => {
  // the form went back to its old values, then the page came with the new ones
  assert.deepEqual(followSaved({ imei: '', grade: 'good' }, { imei: '123', grade: 'fair' }, { imei: '', grade: 'good' }), { imei: '123', grade: 'fair' });
  // someone else saved while this person types in one field
  assert.deepEqual(followSaved({ note: 'a', price: '1' }, { note: 'b', price: '2' }, { note: 'my words', price: '1' }), { note: 'my words', price: '2' });
  // a field that came or went with the page
  assert.deepEqual(followSaved({ a: '1', b: '2' }, { b: '2', c: '3' }, { a: '1', b: '2' }), { b: '2', c: '3' });
  // a box the page holds no value for keeps its words when the page is read again
  assert.deepEqual(followSaved<Record<string, string>>({ name: 'A' }, { name: 'B' }, { name: 'A', add: 'my words' }), { name: 'B', add: 'my words' });
});

test('a sent message leaves its box, a saved setting stays, and a form that asks for more keeps what was typed', () => {
  assert.deepEqual(afterSent({ body: 'Hello', email: true }, { body: '', email: false }, { body: 'Hello', email: true }), { body: '', email: false });
  assert.deepEqual(afterSent({ name: 'New' }, { name: 'New' }, { name: 'New' }), { name: 'New' });
  assert.deepEqual(afterSent({ body: 'Hello' }, { body: '' }, { body: 'Hello and more' }), { body: 'Hello and more' });
  assert.deepEqual(afterSent({ email: 'a@example.test' }, { email: '', code: '' }, { email: 'a@example.test' }), { email: 'a@example.test' });
});
