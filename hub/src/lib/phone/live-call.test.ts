import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeCaller } from '../../../../packages/kit/src/comms/brand.ts';
import { greetingFor, scriptTabs } from '../../../../packages/kit/src/comms/calls.ts';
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
