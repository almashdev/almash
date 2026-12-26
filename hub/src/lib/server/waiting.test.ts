import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBusiness } from './waiting.ts';
import type { BizResult } from './bizclient.ts';

// 0047: nobody leaves the list because a business did not answer, and a request already given a price is not waiting for us.
const ok = (data: unknown, next: string | null = null): BizResult => ({ ok: true, status: 200, data, next_cursor: next, as_of: null });
const no = (status: number, code: string): BizResult => ({ ok: false, status, code, message: '' });

test('new leads and new requests are read, page by page', async () => {
  const asked: string[] = [];
  const w = await readBusiness(async (_, p) => {
    asked.push(p);
    if (p.startsWith('/leads')) return p.includes('cursor') ? ok([{ id: 'L2', status: 'new' }]) : ok([{ id: 'L1', status: 'new', name: 'Avery Sample', created_at: 't' }, { id: 'L0', status: 'won' }], 'a b');
    if (p.startsWith('/orders')) return ok([{ id: 'O1', status: 'requested', status_group: 'new' }, { id: 'O2', status: 'quoted', status_group: 'new' }, { id: 'O3', status: 'paid', status_group: 'active' }]);
    return ok([{ id: 'T1' }, null, { id: 5 }]);
  }, 'shop');
  assert.deepEqual([w.leads!.map((x) => x.id), w.requests!.map((x) => x.id), w.todos, w.tooLong], [['L1', 'L2'], ['O1'], ['T1'], []]);
  assert.equal(w.leads![0]!.name, 'Avery Sample');
  assert.ok(asked.includes('/leads?status=new&limit=200&cursor=a%20b'));
});
test('a part that fails is unknown, not empty', async () => {
  let n = 0;
  const w = await readBusiness(async (_, p) => (p.startsWith('/leads') ? no(404, 'not_supported') : p.startsWith('/orders') ? (n++ ? no(0, 'timeout') : ok([], 'more')) : ok('nonsense')), 'shop');
  assert.deepEqual(w, { leads: [], requests: null, todos: null, tooLong: [] });
});
test('a list without an end is said, not guessed', async () => {
  const w = await readBusiness(async (_, p) => (p.startsWith('/todos') ? ok([{ id: 'T' }], 'again') : ok([])), 'shop');
  assert.deepEqual([w.todos, w.tooLong], [null, ['To dos']]);
});
