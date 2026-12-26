import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ago, replyHealth, type ReplyChannelRow } from './model.ts';

const row = (o: Partial<ReplyChannelRow>): ReplyChannelRow => ({ channel: 'sms', label: 'Text', on: true, connected: true, missing: null, window_minutes: 10, last_in: null, last_reply: null, code_7d: 0, assistant_7d: 0, person_7d: 0, unanswered: 0, ...o });

test('a channel is off, not connected, late or answering', () => {
  assert.equal(replyHealth(row({ on: false })), 'off');
  assert.equal(replyHealth(row({ connected: false })), 'not_connected');
  assert.equal(replyHealth(row({ unanswered: 2 })), 'late');
  assert.equal(replyHealth(row({})), 'ok');
});
test('times are plain words', () => {
  const now = new Date('2026-03-02T12:00:00Z');
  assert.equal(ago(null, now), 'never');
  assert.equal(ago('2026-03-02T11:57:00Z', now), '3 min ago');
  assert.equal(ago('2026-03-02T10:00:00Z', now), '2 h ago');
  assert.equal(ago('2026-02-26T12:00:00Z', now), '4 d ago');
});
