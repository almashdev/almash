import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askRow, askedFirst, rowFirst, rowsFirst, withRowFirst } from './row-first.ts';

const card = (id: string) => ({ t: 'card', blocks: [{ t: 'h3', text: `Refund ${id}` }, { t: 'button', label: 'Approve', act: { act: 'go', label: 'Approve', params: { id } } }] });
const doc = { title: 'Approvals', blocks: [{ t: 'h2', text: 'Waiting' }, card('a-1'), card('a-10'), card('b-2'), { t: 'h2', text: 'Done' }, card('c-3'), { t: 'list', items: [{ id: 'x', title: 'X' }, { id: 'y', title: 'Y', to: '/staff/runs/y-9' }] }] };
const names = (d: typeof doc) => d.blocks.map((b) => ('text' in b ? b.text : JSON.stringify(b).match(/Refund ([\w-]+)/)?.[1] ?? b.t));

test('the card an alert names comes first under its own heading, marked; no other card moves', () => {
  const d = rowFirst(doc, 'b-2');
  assert.deepEqual(names(d), ['Waiting', 'b-2', 'a-1', 'a-10', 'Done', 'c-3', 'list']);
  assert.match(JSON.stringify(d.blocks[1]), /From your alert/);
  assert.deepEqual(names(rowFirst(doc, 'c-3')), names(doc), 'it stays under Done');
});
test('a line of a list is found by its link; a part of another id or an unknown id changes nothing', () => {
  assert.doesNotMatch(JSON.stringify(rowFirst({ data: { blocks: [{ t: 'list', rows: [{ id: 'p', title: 'P' }, { id: 'q', title: 'Q' }] }] } }, 'q', false)), /From your alert|"p".*"q"/);
  const l = rowFirst(doc, 'y-9').blocks[6] as { items: Array<{ id: string; badge?: unknown }> };
  assert.deepEqual(l.items.map((i) => i.id), ['y', 'x']);
  assert.ok(l.items[0]!.badge);
  for (const id of ['b', 'a-', 'nobody', '"', 'x'.repeat(200)]) assert.equal(rowFirst(doc, id), doc, id);
});
test('only a page read with ?on= is changed', async () => {
  const ask = async (u: string, init?: RequestInit, type = 'application/json') => (await withRowFirst(new Request(`https://example.test/api/m/v1${u}`, init), new Response(JSON.stringify({ ok: true, doc }), { headers: { 'content-type': type, etag: 'x' } }))).text();
  const plain = JSON.stringify({ ok: true, doc });
  assert.notEqual(await ask('/v/staff/approvals?on=b-2'), plain);
  assert.notEqual(await ask(`/staff/screen?path=${encodeURIComponent('/staff/approvals?on=b-2')}`), plain);
  assert.equal(await ask('/v/staff/approvals'), plain);
  assert.equal(await ask('/v/staff/approvals?on=b-2', { method: 'POST' }), plain);
});
test('plain rows: the row comes first in the list that holds it once; an id many rows share moves nothing', () => {
  const data = { ok: 1, rows: [{ id: 1, to: 'a' }, { id: 2, to: 'a' }, { id: 7, to: 'b' }], inner: { more: [{ ref: 'x' }, { ref: '7' }] } };
  assert.deepEqual(rowsFirst(data, '7'), { ok: 1, rows: [{ id: 7, to: 'b' }, { id: 1, to: 'a' }, { id: 2, to: 'a' }], inner: { more: [{ ref: '7' }, { ref: 'x' }] } });
  for (const id of ['a', '9', 'rows']) assert.equal(rowsFirst(data, id), data);
});
test('the page that was opened names the row, by its path or by the id alone', () => {
  const data = { rows: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }, order = () => askedFirst(data).rows.map((r) => r.id).join('');
  askRow('/staff/refunds'); askRow(undefined); assert.equal(order(), 'abc');
  askRow('/staff/refunds?view=x&on=c#top'); assert.equal(order(), 'cab');
  askRow('b'); assert.equal(order(), 'bca');
});
