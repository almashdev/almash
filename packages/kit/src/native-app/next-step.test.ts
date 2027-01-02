import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStepCard, trackLine, type Block } from './view.ts';

const inside = (b: Block) => (b.t === 'card' ? b.blocks : []);

test('the next step card is made of parts every app draws, and a track an older app skips', () => {
  const action = { label: 'Sign', to: '/account/sign' };
  const card = nextStepCard({ status: 'Approved', step: 'Sign your agreement.', waitsOn: 'Waiting on you', action, track: { steps: ['Asked', 'Sign', 'Pay'], at: 1 } }, 'next');
  assert.equal(card.id, 'next');
  assert.deepEqual(inside(card).map((b) => b.t), ['badges', 'h3', 'quiet', 'track', 'button']);
  assert.deepEqual(inside(card).at(-1), { t: 'button', ...action });
});
test('left out parts are left out', () => {
  assert.deepEqual(inside(nextStepCard({ status: 'Done', step: 'Nothing to do.' })).map((b) => b.t), ['badges', 'h3']);
});
test('the track says which step this is', () => {
  assert.equal(trackLine({ steps: ['Asked', 'Sign', 'Pay'], at: 1 }), 'Step 2 of 3: Sign');
  assert.equal(trackLine({ steps: ['Asked', 'Sign', 'Pay'], at: 3 }), 'All 3 steps done');
});
