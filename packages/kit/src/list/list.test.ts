import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h, Fragment, type ReactNode } from 'react';
// @ts-expect-error -- the kit has no types for react-dom of its own
import { renderToStaticMarkup } from 'react-dom/server';
import { listData, listSortRoute, pickItems, rowAsked, rowOf, savedSorts, timeIn, wordsIn } from './model.ts';

const Badge = (_: { status: string; word?: string }) => null;
const Contact = (_: { p: { name: string; email: string; notes: string } }) => null;
const row = (name: ReactNode, status: string, i: number) => h('tr', { key: `r${i}` }, h('td', null, name), h('td', null, h(Badge, { status })), h('td', null, `$${i}`));
const HEAD = ['Customer', 'Status', 'Total'];
const names = ['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal', 'Ivy'];
const rows = names.map((n, i) => row(n, i % 3 ? 'to_pay' : 'paid', i));

test('the words of a row: its text, a badge in the words on the screen, and of a record only what such a part shows', () => {
  assert.equal(wordsIn(h('td', null, 'Order ', h('b', null, 12), h(Badge, { status: 'to_pay' }))), 'Order 12 to pay');
  assert.equal(wordsIn(h(Badge, { status: 'x' }), (s) => (s === 'x' ? 'Taken down' : undefined)), 'Taken down');
  assert.equal(wordsIn(h(Contact, { p: { name: 'Ada', email: 'ada@example.test', notes: 'private' } })), 'Ada ada@example.test');
  assert.equal(wordsIn(h('td', null, 'Bo', h('form', { action: '/x' }, h('button', null, 'Refund')))), 'Bo');
  assert.equal(wordsIn(h('td', null, h('select', { defaultValue: 'b' }, h('option', { value: 'a' }, 'Won'), h('option', { value: 'b' }, 'Lost')), h('button', null, 'Save'))), 'Lost');
});

test('filters come from the headings, with the usual order unless the page says newest', () => {
  const d = listData(rows, HEAD);
  assert.deepEqual(d.filters, [{ name: 'Status', options: ['Paid', 'To pay'] }]);
  assert.deepEqual([d.id, d.sorts, d.def, d.tools, d.cap], ['customer-status-total', ['usual', 'az'], 'usual', true, null]);
  assert.deepEqual(pickItems(d, '', { Status: 'Paid' }, 'usual').map((i) => i.n), ['ada', 'di', 'gus']);
  assert.deepEqual(pickItems(d, 'PAY  b', {}, 'usual').map((i) => i.n), ['bo']);
  assert.equal(pickItems(d, '', { Status: 'Gone', Other: 'x' }, 'usual').length, 9, 'a kept filter the list no longer has is ignored');
  const n = listData(rows, HEAD, { order: 'newest', id: 'Orders', cap: 9 });
  assert.deepEqual([n.id, n.sorts, n.cap], ['orders', ['newest', 'oldest', 'az'], 9]);
  assert.equal(pickItems(n, '', {}, 'oldest')[0]!.n, 'ivy');
  assert.deepEqual(pickItems(listData(['b', '', 'A'].map((x, i) => row(x, 's', i)), HEAD), '', {}, 'az').map((i) => i.n), ['a', 'b', '']);
});

test('times are read as the sites write them; a list that is newest first says so by itself', () => {
  const now = Date.UTC(2026, 11, 26), at = (s: string) => { const n = timeIn(s, now); return n === null ? null : new Date(n).toISOString().slice(0, 16); };
  assert.deepEqual(['Nov 8, 3:05 p.m.', 'November 8, 2026', 'Sun, Nov 8, 2026, 12:05 a.m.', '8 Nov, 15:05 UTC', '2026-11-08', '08/11/2026', 'Feb 1, 9:00 a.m.', 'Jan 3'].map(at),
    ['2026-11-08T15:05', '2026-11-08T00:00', '2026-11-08T00:05', '2026-11-08T15:05', '2026-11-08T00:00', '2026-11-08T00:00', '2026-02-01T09:00', '2027-01-03T00:00']);
  assert.deepEqual(['', 'Nov', 'not yet', 'Nov 3 to Nov 5', '12'].map(at), [null, null, null, null, null]);
  const dated = (days: Array<number | null>, head = 'When') => listData(days.map((d, i) => h('tr', { key: i }, h('td', null, `N${i}`), h('td', null, d === null ? '' : `Nov ${d}, 2026`))), ['Name', head]);
  assert.deepEqual([dated([9, 7, 7, 2]).def, dated([9, 7, 7, 2]).sorts], ['newest', ['newest', 'oldest', 'az']]);
  const mixed = dated([2, null, 9, 7]);
  assert.deepEqual([mixed.def, mixed.sorts], ['usual', ['usual', 'newest', 'oldest', 'az']]);
  assert.deepEqual(pickItems(mixed, '', {}, 'newest').map((i) => i.n), ['n2', 'n3', 'n0', 'n1']);
  assert.deepEqual(pickItems(mixed, '', {}, 'oldest').map((i) => i.n), ['n0', 'n3', 'n2', 'n1']);
  const old = new Date(Date.now() + 5 * 86_400_000), md = `${old.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })} ${old.getUTCDate()}`;
  const one = (head: string) => listData([h('tr', { key: 1 }, h('td', null, 'a'), h('td', null, md)), h('tr', { key: 2 }, h('td', null, 'b'), h('td', null, 'Jan 1, 2020'))], ['Name', head]).items[0]!.d!;
  assert.ok(one('Joined') < Date.now(), 'nobody joined next week');
  assert.deepEqual(dated([9, 2], 'Due').sorts, ['usual', 'az'], 'a due date is not when a row began');
});

test('no tools on a short list, on rows somebody fills in, or where the page says so; joined cells are found by words only', () => {
  assert.equal(listData(rows.slice(0, 7), HEAD).tools, false);
  const field = (f: ReactNode) => [...rows, h('tr', { key: 'x' }, h('td', null, f), h('td'), h('td'))];
  assert.equal(listData(field(h('input', { type: 'checkbox', name: 'pick' })), HEAD).tools, false);
  assert.equal(listData(field(h('form', null, h('input', { name: 'why' }))), HEAD).tools, true, 'a form of its own row is sent by itself');
  assert.equal(listData(rows, HEAD, { tools: false }).tools, false);
  assert.deepEqual(listData(rows, HEAD, { sort: false }).sorts, ['usual']);
  assert.equal(listData([...rows, row('Total', '', 9)], HEAD).tools, false, 'a report keeps its sum at the foot');
  assert.deepEqual(listData(names.map((n, i) => h('tr', { key: n }, h('td', null, `Nov ${20 - i}, 2026`), h('td', null, n))), ['When', 'Who']).sorts, ['newest', 'oldest'], 'no A to Z of dates');
  const d = listData(h(Fragment, null, rows, h('tr', { key: 'all' }, h('td', { colSpan: 3 }, 'All 36'))), HEAD);
  assert.deepEqual([d.items.length, d.filters, d.sorts], [10, [], ['usual']]);
  assert.equal(pickItems(d, 'all 36', {}, 'usual').length, 1);
});

test('the bar and the rows are drawn on the server in the saved order; a long list folds', async (t) => {
  let L: typeof import('./ListTools.tsx');
  try { L = await import(new URL('../../dist/list/ListTools.js', import.meta.url).href) as typeof L; } catch { t.skip('dist/ is not built'); return; }
  const many = Array.from({ length: 100 }, (_, i) => row(`N${i}`, 'paid', i));
  const page = (r: ReactNode, saved = {}) => renderToStaticMarkup(h(L.SortPrefs, { saved, children: h(L.ListTools, { data: listData(r, HEAD, { order: 'newest', id: 'orders' }), children: h('table', null, h('tbody', null, h(L.ListRows))) }) }));
  assert.match(page(many), /N0<.*N49<(?!.*N50<).*Show 50 more/s);
  assert.match(page(many), /100 loaded, there may be more/);
  const Do = (_: { label: string; children?: ReactNode }) => null, typed = many.map((r, i) => (i < 98 ? r : h('tr', { key: `d${i}` }, h('td', null, `D${i}`), h('td'), h('td', null, i === 98 ? h(Do, { label: 'Hold' }) : h(Do, { label: 'Hold', children: h('input', { name: 'why' }) })))));
  assert.match(page(typed), /<tr hidden=""><td>D99/, 'a row somebody may have typed in is hidden, not taken away');
  assert.doesNotMatch(page(typed), /D98/);
  assert.match(page(rows, { orders: 'oldest' }), /Ivy.*Ada/s);
  assert.doesNotMatch(page(rows.slice(0, 3)), /list-find/);
  const { Listed } = await import(new URL('../../dist/list/Listed.js', import.meta.url).href) as typeof import('./Listed.tsx');
  const ul = h('div', null, h('h2', null, 'Jobs'), h('ul', { className: 'jobs' }, names.map((n) => h('li', { key: n }, n))));
  const seen = renderToStaticMarkup(h(Listed, { id: 'jobs', by: names.map((n, i) => ({ Name: n, Status: i % 3 ? 'to_pay' : 'paid' })), children: ul }));
  assert.match(seen, /Status: all.*To pay \(6\).*<h2>Jobs<\/h2><ul class="jobs"><li>Ada/s, 'a plain list keeps its look and gets the tools');
  assert.match(renderToStaticMarkup(h(Listed, { id: 'jobs', by: [{ Name: 'x' }], children: ul })), /<li>Ivy/, 'columns that do not fit the rows are left out');
});

test('POST /api/list-sort: only a signed-in person of this site, a known sort, a small body', async () => {
  const kept: unknown[] = []; let me: string | null = 'p1';
  const POST = listSortRoute({ who: async () => me, save: async (...a) => { kept.push(a); } });
  const send = (b: unknown, x: Record<string, string> = {}) => POST(new Request('https://a.test/api/list-sort', { method: 'POST', body: JSON.stringify(b), headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...x } })).then((r) => r.status);
  assert.equal(await send({ list: 'orders', sort: 'oldest' }), 204);
  assert.equal(await send({ list: 'orders', sort: 'oldest' }, { 'sec-fetch-site': 'cross-site' }), 403);
  assert.equal(await send({ list: 'orders', sort: 'oldest' }, { 'content-type': 'text/plain' }), 415);
  assert.equal(await send({ list: 'Orders;', sort: 'oldest' }), 400);
  assert.equal(await send({ list: 'orders', sort: 'drop' }), 400);
  assert.equal(await send({ list: 'orders', sort: 'x'.repeat(400) }), 413);
  me = null; assert.equal(await send({ list: 'orders', sort: 'oldest' }), 401);
  assert.deepEqual(kept, [['p1', 'orders', 'oldest']]);
  assert.deepEqual(savedSorts({ orders: 'az', 'Bad Id': 'az', x1: 'nope' }), { orders: 'az' });
  assert.deepEqual(savedSorts(null), {});
});

test('an alert names one row of a list (?on=): its key is found, and nothing odd is looked for', () => {
  assert.equal(rowAsked('tab=x&on=r4'), 'r4');
  assert.equal(rowAsked('on=%22%5D%3Cimg'), null);
  assert.equal(rowAsked(''), null);
  const { items } = listData(rows, HEAD);
  assert.equal(rowOf(items, 'r4'), items[4]);
  assert.equal(rowOf(items, '4'), undefined, 'the whole id, not its end');
  assert.equal(rowOf(items, null), undefined);
  assert.equal(rowOf(listData(h(Fragment, null, h('li', { key: 'a:1' }, 'x'), [h('li', { key: 'b' }, 'y')]), []).items, 'a:1')?.t, 'x');
});
