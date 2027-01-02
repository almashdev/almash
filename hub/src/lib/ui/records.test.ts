import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listReads, recordRead } from './records.ts';

const reads = (...names: string[]) => names.map((n) => ({ call: 'staff_read', name: n }));
test('a list finds the read of one of its rows, whatever the business calls it', () => {
  const r = reads('claims', 'claim', 'leads_list', 'lead_get', 'disputes', 'dispute_kit', 'inbox', 'thread', 'print_shops', 'print_shop', 'social', 'seo');
  assert.equal(recordRead(r, 'claims')?.name, 'claim');
  assert.equal(recordRead(r, 'leads_list')?.name, 'lead_get');
  assert.equal(recordRead(r, 'disputes')?.name, 'dispute_kit');
  assert.equal(recordRead(r, 'inbox')?.name, 'thread');
  assert.equal(recordRead(r, 'print_shops')?.name, 'print_shop');
  assert.equal(recordRead(r, 'social'), undefined);
  assert.equal(recordRead(r, 'claim'), undefined);
});
test('Business admin lists only what opens by itself', () => {
  const r = [...reads('claims', 'claim', 'lead_call', 'availability', 'lead_duplicates', 'inbox', 'thread', 'statements', 'statement'), { call: 'staff_do', name: 'social_act' }];
  assert.deepEqual(listReads(r).map((x) => x.name), ['claims', 'lead_duplicates', 'inbox', 'statements']);
});
test('a record read whose list is not offered stays listed', () => {
  assert.deepEqual(listReads(reads('finance_model', 'issue')).map((x) => x.name), ['finance_model', 'issue']);
});
