import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSteps } from './tick-steps.ts';

test('a step that fails or hangs never stops the next one, and a hanging one is not started twice', async () => {
  const ran: string[] = [];
  let end = () => {};
  const steps = [
    { name: 'bad', run: async () => { throw new Error('no table'); } },
    { name: 'hangs', run: () => { ran.push('hangs'); return new Promise<void>((ok) => { end = ok; }); } },
    { name: 'good', run: async () => { ran.push('good'); } }
  ];
  const one = await runSteps(steps, 20);
  assert.deepEqual(one.map((r) => [r.name, r.ok]), [['bad', false], ['hangs', false], ['good', true]]);
  assert.equal(one[0]!.error, 'no table');
  const two = await runSteps(steps, 20);
  assert.match(two[1]!.error!, /has not ended/);
  assert.deepEqual(ran, ['hangs', 'good', 'good']);
  end(); await new Promise((r) => setTimeout(r, 0));
  await runSteps([steps[1]!], 5);
  assert.equal(ran.length, 4);
  end();
});
