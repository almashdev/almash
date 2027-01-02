import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBusiness, readTodos } from './waiting.ts';
import type { BizResult } from './bizclient.ts';

// 0047: nobody leaves the list because a business did not answer, and a request already given a price is not waiting for us.
const ok = (data: unknown, next: string | null = null): BizResult => ({ ok: true, status: 200, data, next_cursor: next, as_of: null });
const no = (status: number, code: string): BizResult => ({ ok: false, status, code, message: '' });

test('new leads and new requests are read, page by page', async () => {
  const asked: string[] = [];
  const w = await readBusiness(async (_, p) => {
    asked.push(p);
    if (p.startsWith('/leads')) return p.includes('cursor') ? ok([{ id: 'L2', status: 'new' }]) : ok([{ id: 'L1', status: 'new', name: 'Avery Sample', created_at: 't', message: 'Is it free?' }, { id: 'L0', status: 'won' }], 'a b');
    if (p.startsWith('/orders')) return ok([{ id: 'O1', kind: 'booking', status: 'requested', status_group: 'new' }, { id: 'O2', kind: 'job', status: 'quoted', status_group: 'new' }, { id: 'O3', kind: 'booking', status: 'confirmed', status_group: 'active' },
      { id: 'O4', kind: 'order', status: 'new', status_group: 'new' }, { id: 'O5', kind: 'order', status: 'paid', status_group: 'waiting' }]);
    return ok([{ id: 'T1', status: 'open', title: 'A chat waits', detail: 'They wrote: hello', role: 'sales', url: '/staff/chat?c=1', priority: 'high' }, null, { id: 5 }, { id: 'T2', status: 'snoozed' }]);
  }, 'shop');
  assert.deepEqual([w.leads!.rows.map((x) => x.id), w.leads!.from, w.todos!.ids, w.todos!.whole], [['L1', 'L2'], null, { T1: 'open', T2: 'snoozed' }, true]);
  assert.deepEqual(w.requests!.rows.map((x) => x.id), ['O1', 'O5'], 'no price given yet, and an order only once it is paid');
  assert.equal(w.leads!.rows[0]!.name, 'Avery Sample');
  assert.equal(w.leads!.rows[0]!.message, 'Is it free?', 'what the person wrote goes along');
  assert.deepEqual(w.todos!.rows[0], { id: 'T1', title: 'A chat waits', detail: 'They wrote: hello', role: 'sales', url: '/staff/chat?c=1' }, 'so do the words of a To do (0059)');
  assert.ok(asked.includes('/leads?status=new&limit=200&cursor=a%20b'));
});
test('a part that fails is unknown, not empty', async () => {
  const w = await readBusiness(async (_, p) => (p.startsWith('/leads') ? no(404, 'not_supported') : p.startsWith('/orders') ? no(0, 'timeout') : ok('nonsense')), 'shop');
  assert.deepEqual(w, { leads: { rows: [], from: null }, requests: null, todos: null });
});
test('a list that breaks off or never ends still gives what was read, and says how far', async () => {
  let n = 0;
  const w = await readBusiness(async (_, p) => (p.startsWith('/leads') ? (n++ ? no(0, 'timeout') : ok([{ id: 'L1', status: 'new', created_at: '2027-01-02' }, { id: 'L0', status: 'won', created_at: '2027-01-01' }], 'more')) : ok([{ id: 'T', status: 'open', placed_at: 'p' }], 'again')), 'shop');
  assert.deepEqual([w.leads!.rows.length, w.leads!.from, w.requests!.from, w.todos!.whole], [1, '2027-01-01', 'p', false]);
});
test('the open To dos of a business that is not open yet are read on their own, and no answer is not an empty list', async () => {
  const t = await readTodos(async () => ok([{ id: 'T1', status: 'open' }]), 'shop');
  assert.deepEqual([t!.ids, t!.whole], [{ T1: 'open' }, true]);
  assert.equal(await readTodos(async () => no(0, 'timeout'), 'shop'), null);
});
