import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeCaller } from '../../../../packages/kit/src/comms/brand.ts';
import { callerTitle, companyBeside, greetingFor, scriptTabs } from '../../../../packages/kit/src/comms/calls.ts';
import { buildLiveCall, toRecord, type PopupRow } from './live-call.ts';

const brands = [{ id: 'cleanx', name: 'Clean X' }, { id: 'zillx', name: 'Zill X' }, { id: 'ajarx', name: 'Ajar X' }];
const row: PopupRow = {
  event: { id: 'e1', thread_id: 't1', channel: 'call', at: '2026-11-12T15:00:00Z', answered_at: null, ended_at: null, status: 'ringing' },
  thread: { id: 't1', number: '+14165559999', name: 'Robin Caller', marketing_opt_out: false },
  past: { calls: 2, texts: 1, last_at: '2026-11-10T15:00:00Z' },
  matches: [{ business: 'ajarx', customer_id: 'old-7', source: 'lookup' }],
  line_businesses: ['ajarx', 'cleanx', 'zillx'], recent: [],
  notes: [{ id: 3, business: null, at: '2026-11-11T15:00:00Z', text: 'Untagged note', author: 'Cara', from_call: true }]
};

test('lookup answers become records; bad items are dropped, items are tagged with the business', () => {
  const r = toRecord('zillx', { id: 'z9', name: 'Robin', items: [{ kind: 'job', id: 'j1', label: 'Hoodies', status: 'open', at: '2026-11-12T10:00:00Z' }, { kind: 'invoice', id: 'x', at: 1 }] })!;
  assert.equal(r.items.length, 1);
  assert.equal(r.items[0]!.brand, 'zillx');
  assert.equal(toRecord('zillx', null), null);
});

test('one match tags that business; several default to the most recent open item; none is untagged', () => {
  const z = toRecord('zillx', { id: 'z9', name: 'Robin', items: [{ kind: 'job', id: 'j1', status: 'open', at: Date.parse('2026-11-12T10:00:00Z') }] })!;
  const c = toRecord('cleanx', { id: 'c4', name: 'Robin C', items: [{ kind: 'lead', id: 'l1', status: 'new', at: Date.parse('2026-11-01T10:00:00Z') }] })!;
  assert.equal(buildLiveCall(row, brands, routeCaller([z], brands)).match.tagged, 'zillx');
  const two = buildLiveCall(row, brands, routeCaller([c, z], brands));
  assert.equal(two.match.mode, 'several');
  assert.equal(two.match.tagged, 'zillx');
  const none = buildLiveCall({ ...row, matches: [] }, brands, routeCaller([], brands));
  assert.equal(none.match.mode, 'none');
  assert.equal(none.match.tagged, null);
});

test('a business that did not answer keeps its last known match, listed as unreachable', () => {
  const c = buildLiveCall(row, brands, routeCaller([], brands, ['ajarx']));
  assert.deepEqual(c.match.records.map((r) => r.brand), ['ajarx']);
  assert.deepEqual(c.match.unreachable, ['ajarx']);
  assert.equal(c.match.records[0]!.name, 'Robin Caller', 'the directory name fills in');
});

test("the greeting is the staff member's own name, never a business; script tabs open on the match", () => {
  const c = buildLiveCall(row, brands, routeCaller([toRecord('zillx', { id: 'z9', name: 'Robin Caller' })!], brands));
  assert.equal(greetingFor(c, 'Cara'), 'Hi Robin, this is Cara. How can I help?');
  const tabs = scriptTabs(brands, { cleanx: { situations: [], faq: [] }, zillx: { situations: [], faq: [] } }, c.match.tagged);
  assert.deepEqual(tabs.map((t) => `${t.id}:${t.active}`), ['cleanx:false', 'zillx:true']);
  assert.equal(c.live, true);
  assert.equal(c.notes[0]!.brand, null);
});

test('0018: an unknown caller staff filed under a business opens that business and its scripts', () => {
  const c = buildLiveCall({ ...row, matches: [{ business: 'cleanx', customer_id: null, source: 'staff' }] }, brands, routeCaller([], brands));
  assert.equal(c.match.mode, 'one');
  assert.equal(c.match.tagged, 'cleanx');
  assert.equal(scriptTabs(brands, { cleanx: { situations: [], faq: [] }, zillx: { situations: [], faq: [] } }, c.match.tagged).find((t) => t.active)?.id, 'cleanx');
  // a business's own record found live wins over the filing
  const z = toRecord('zillx', { id: 'z9', name: 'Robin', items: [] })!;
  assert.deepEqual(buildLiveCall({ ...row, matches: [{ business: 'zillx', customer_id: null, source: 'staff' }] }, brands, routeCaller([z], brands)).match.records.map((r) => r.customerId), ['z9']);
});

test('0018: a business off the line (not in the brands list) is never a match, even when it knows the number', () => {
  const t = toRecord('tokenrocket', { id: 't1', name: 'Tara', items: [] })!;
  const c = buildLiveCall({ ...row, matches: [{ business: 'tokenrocket', customer_id: 't1', source: 'directory' }] }, brands, routeCaller([t], brands, ['tokenrocket']));
  assert.equal(c.match.mode, 'none');
  assert.equal(greetingFor(c, 'Sam'), 'Hello, this is Sam. How can I help?', 'the greeting is the staff member\'s name and no business');
});

test('0032: the caller\'s company is on the record and beside the name, for the business on screen only', () => {
  const z = toRecord('zillx', { id: 'z9', name: 'Robin Caller', company: '  Example Property Ltd ', items: [] })!;
  const a = toRecord('cleanx', { id: 'c4', name: 'Robin Caller' })!;
  assert.equal(z.company, 'Example Property Ltd');
  assert.equal(a.company, null, 'a business that sends no company still works');
  assert.equal(toRecord('zillx', { id: 'z9', company: 'x'.repeat(300) })!.company!.length, 120);
  const c = buildLiveCall(row, brands, routeCaller([a, z], brands));
  assert.equal(callerTitle(c), 'Robin Caller');
  assert.equal(companyBeside(c, z), 'Example Property Ltd');
  assert.equal(companyBeside(c, a), null);
  // a company account with no person: the company is the title, said once, and the greeting is not to "Example"
  const only = buildLiveCall({ ...row, thread: { ...row.thread, name: null } }, brands, routeCaller([toRecord('zillx', { id: 'z9', company: 'Example Property Ltd' })!], brands));
  assert.equal(callerTitle(only), 'Example Property Ltd');
  assert.equal(companyBeside(only, only.match.records[0]!), null);
  const named = buildLiveCall(row, brands, routeCaller([toRecord('zillx', { id: 'z9', name: 'Example Property Ltd', company: 'Example Property Ltd' })!], brands));
  assert.equal(greetingFor(named, 'Cara'), 'Hello, this is Cara. How can I help?');
  // a business that does not answer keeps the company it last sent
  const kept = buildLiveCall({ ...row, matches: [{ business: 'ajarx', customer_id: 'old-7', company: 'Example Property Ltd', source: 'lookup' }] }, brands, routeCaller([], brands, ['ajarx']));
  assert.equal(companyBeside(kept, kept.match.records[0]!), 'Example Property Ltd');
});

test('the open work of every business is read: open_items, its own word for an item, and a list of customers', () => {
  const r = toRecord('zillx', [{ id: 'z9', name: 'Robin', open_items: [
    { kind: 'order', id: 'o1', label: 'Order 10001, paid', at: '2026-11-12T10:00:00Z', url: '/staff/orders/o1' },
    { kind: 'rental', number: 'R-100', status: 'accepted', url: '/staff/requests/q1' }, { kind: 'invoice', id: 'x' }] }])!;
  assert.deepEqual(r.items.map((i) => [i.kind, i.id, i.label, i.status, i.open]), [['job', 'o1', 'Order 10001, paid', '', true], ['booking', '/staff/requests/q1', 'R-100', 'accepted', true]]);
  assert.equal(r.items[1]!.at, 0, 'an item with no time sorts last');
  assert.equal(toRecord('zillx', []), null, 'an empty list is an unknown number');
});
