import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupPerson, hotOf, hotTone, type FeedAlert } from './person.ts';

const at = (min: number) => new Date(Date.UTC(2026, 5, 1, 15, min)).toISOString();
const a = (id: string, min: number, over: Partial<FeedAlert> = {}): FeedAlert => ({ id, title: `Message ${id}`, url: '/staff/chat?c=12', created_at: at(min), read_at: null, tier: 'normal', ...over });

test('back to back alerts about one person are one card, oldest line first; a gap or a list page keeps them apart', () => {
  const g = groupPerson([a('5', 40), a('4', 30, { tier: 'urgent', read_at: at(31) }), a('x', 25, { url: '/staff/leads/7' }), a('3', 10), a('l2', 9, { url: '/staff/visitors' }), a('l1', 8, { url: '/staff/visitors' })]);
  assert.deepEqual(g.map((c) => c.lines.map((l) => l.id)), [['3', '4', '5'], ['x'], ['l2'], ['l1']]);
  assert.deepEqual([g[0]!.id, g[0]!.tier, g[0]!.unread], ['5', 'urgent', true]);
  assert.equal(groupPerson([a('2', 50), a('1', 10)]).length, 2);
  assert.equal(groupPerson([a('2', 50, { url: '/a', entity: 'lead', entity_id: 'q' }), a('1', 45, { url: '/b', entity: 'lead', entity_id: 'q' })]).length, 1);
});

test('a hot visitor alert gives its score, colour band and reasons; others give none', () => {
  assert.deepEqual(hotOf(a('1', 0, { code: 'visitor_hot', body: 'Score 82: Tapped to call or write; Asked for a price' })), { score: 82, tone: 'blazing', reasons: ['Tapped to call or write', 'Asked for a price'] });
  assert.equal(hotOf(a('1', 0, { code: 'visitor_hot', body: 'Open Visitors to see the pages viewed.' })), null);
  assert.equal(hotOf(a('1', 0, { body: 'Hello' })), null);
  assert.deepEqual([80, 60, 30, 5].map((n) => hotTone(n)), ['blazing', 'hot', 'warm', 'cold']);
});

test('a list page with a number in its query is about nobody', () => {
  const at = (n: number) => new Date(Date.UTC(2026, 11, 1, 10, n)).toISOString();
  assert.equal(groupPerson([{ id: '2', title: 'b', url: '/staff/leads?range=30', created_at: at(5) }, { id: '1', title: 'a', url: '/staff/leads?range=30', created_at: at(1) }]).length, 2);
});
