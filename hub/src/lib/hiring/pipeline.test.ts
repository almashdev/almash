import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupPipeline, stageOf, type Candidate } from './pipeline.ts';

const c = (stage: string, over: Partial<Candidate> = {}): Candidate => ({ id: stage, stage, staff_id: null, enrolled: null, staff_status: null, created_at: '2026-11-01T00:00:00Z', ...over });

test('each candidate is in exactly one stage; hired splits on the second factor', () => {
  assert.equal(stageOf(c('applied')), 'applied');
  assert.equal(stageOf(c('hired', { staff_id: 'x', enrolled: false, staff_status: 'invited' })), 'onboarding');
  assert.equal(stageOf(c('hired', { staff_id: 'x', enrolled: true, staff_status: 'active' })), 'onboarded');
  assert.equal(stageOf(c('hired', { staff_id: 'x', enrolled: true, staff_status: 'suspended' })), 'onboarding');
  assert.equal(stageOf(c('declined')), null);
  const g = groupPipeline([c('applied'), c('offer'), c('withdrawn'), c('interview')]);
  assert.deepEqual(g.counts, { applied: 1, screen: 0, interview: 1, offer: 1, onboarding: 0, onboarded: 0 });
  assert.equal(g.out.length, 1);
});
