import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { makeTicket, MAX_NONCE, readTicket, TICKET_SECONDS } from './app-ticket.ts';

const key = randomBytes(32);
const sid = randomUUID();
const nonce = 'n'.repeat(MAX_NONCE);

test('a ticket round trips and fits 16 to 200 characters of the URL-safe set', () => {
  const t = makeTicket(key, { sid, business: 'cleanguys', nonce });
  assert.match(t, /^[A-Za-z0-9_-]{16,200}$/);
  assert.deepEqual(readTicket(key, t), { sid, business: 'cleanguys', nonce });
});
test('the longest business slug still fits', () => {
  assert.match(makeTicket(key, { sid, business: 'x'.repeat(12), nonce }), /^[A-Za-z0-9_-]{16,200}$/);
});
test('expired, tampered and foreign tickets are refused', () => {
  const now = Date.now();
  const t = makeTicket(key, { sid, business: 'cleanguys', nonce }, now);
  assert.equal(readTicket(key, t, now + (TICKET_SECONDS + 1) * 1000), null);
  assert.equal(readTicket(randomBytes(32), t), null);
  assert.equal(readTicket(key, t.slice(0, -2) + 'AA'), null);
  assert.equal(readTicket(key, 'short'), null);
});
