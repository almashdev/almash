import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askContact, chatTitle, contactBody, emptyChat, isChatToken, isContact, mergeChat, shownMessages, withMine, withoutMine } from './visitor-state.ts';

const T = 'a'.repeat(64);
test('an answer adds only new messages and counts what was not seen', () => {
  let s = mergeChat(emptyChat(T), { ok: true, status: 'ai', messages: [{ id: 1, sender: 'ai', body: 'Hi' }, { id: 2, sender: 'visitor', body: 'Hello' }] }, false);
  assert.deepEqual([s.unread, s.last, s.msgs.length], [1, 2, 2]);
  s = mergeChat(s, { ok: true, agent: 'Sam', messages: [{ id: 2, sender: 'visitor', body: 'Hello' }, { id: 3, sender: 'staff', body: 'Joining', staff: 'Sam' }] }, true);
  assert.deepEqual([s.unread, s.last, s.msgs.length, chatTitle('ExampleCo', s.agent)], [0, 3, 3, 'Sam from ExampleCo']);
  assert.equal(mergeChat(s, { ok: true }, true).agent, null);
});
test('typed words show at once, and leave the list when the server has them or they did not go out', () => {
  const s = withMine(emptyChat(T), 'Hello');
  assert.equal(s.msgs.length, 1); assert.ok(s.msgs[0]!.id < 0);
  assert.deepEqual(mergeChat(s, { ok: true, messages: [{ id: 5, sender: 'visitor', body: 'Hello' }] }, true).msgs.map((m) => m.id), [5]);
  assert.equal(withoutMine(s).msgs.length, 0);
});
test('a chat the server no longer knows is forgotten; another fault keeps it', () => {
  const s = mergeChat(emptyChat(T), { ok: true, messages: [{ id: 1, sender: 'ai', body: 'Hi' }] }, true);
  assert.equal(mergeChat(s, { ok: false, error: 'not_found' }, true).token, null);
  assert.equal(mergeChat(s, { ok: false, error: 'server' }, true), s);
});
test('a way to answer is asked for once the two have spoken, and system lines stay hidden', () => {
  const s = mergeChat(emptyChat(T), { ok: true, has_contact: false, messages: [{ id: 1, sender: 'ai', body: 'Hi' }, { id: 2, sender: 'system', body: 'x' }] }, true);
  assert.equal(askContact(s), true);
  assert.equal(askContact({ ...s, hasContact: true }), false);
  assert.equal(askContact(emptyChat()), false);
  assert.deepEqual(shownMessages(s.msgs).map((m) => m.id), [1]);
  assert.deepEqual([contactBody('a@example.test'), contactBody('+15550100'), contactBody('a', true)], [{ email: 'a@example.test' }, { phone: '+15550100' }, { email: 'a' }]);
  assert.deepEqual([isChatToken(T), isChatToken('A'.repeat(64)), isChatToken(null)], [true, false, false]);
});
test('only an email or a phone number is a way to answer', () => {
  assert.deepEqual([{ email: 'a@example.test' }, { phone: '+1 (555) 010-0100' }, { phone: 'nonsense' }, { phone: '12345' }, { email: 'a@b' }, {}].map(isContact), [true, true, false, false, false, false]);
});
