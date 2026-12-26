import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionWords, fillScript, nextCard, progressWords, waitsOn, type Stage } from './model.ts';

const stage = (o: Partial<Stage>): Stage => ({ code: 'sign', label: 'Agreement signed', state: 'current', actor: 'owner', owner_action: 'Sign the agreement', staff_action: 'Remind them to sign',
  bring: null, where: null, expected: '5 minutes', call_script: 'Hi {{first_name}}', items: [], href: null, blockers: [], override: null, ...o });

test('whose turn, in each viewer\'s words', () => {
  assert.equal(waitsOn('owner', 'owner', 'BOOOK'), 'Your turn');
  assert.equal(waitsOn('ops', 'owner', 'BOOOK'), 'With BOOOK');
  assert.equal(waitsOn('owner', 'staff', 'BOOOK'), 'Waiting on the owner');
  assert.equal(waitsOn('sales', 'staff', 'BOOOK'), 'Waiting on Sales');
  assert.equal(waitsOn(null, 'staff', 'BOOOK'), 'Every step is done');
});
test('the one action of the current stage', () => {
  assert.equal(actionWords(stage({}), 'owner'), 'Sign the agreement');
  assert.equal(actionWords(stage({}), 'staff'), 'You can help: remind them to sign');
  assert.equal(actionWords(stage({ actor: 'sales', staff_action: 'Send the agreement' }), 'staff'), 'Send the agreement');
  assert.equal(actionWords(stage({ state: 'done' }), 'owner'), null);
});
test('call scripts and progress', () => {
  assert.equal(fillScript('Hi {{first_name}}, about {{place}} {{x}}', { first_name: 'Olive', place: 'Maple house' }), 'Hi Olive, about Maple house {{x}}');
  assert.equal(progressWords({ done: 3, total: 6 }), '3 of 6 steps done');
});
test('the one thing to do now, for the first page', () => {
  const t = { stages: [stage({ code: 'a', state: 'done' }), stage({ why: 'You are paid after this.', bring: 'Your ID', href: '/sign', blockers: ['The address is missing'] }), stage({ code: 'c', state: 'todo', label: 'First job' })] } as never;
  assert.deepEqual(nextCard(t), { yours: true, title: 'Sign the agreement', why: 'You are paid after this.', time: '5 minutes', bring: 'Your ID', left: ['The address is missing'], after: 'First job', href: '/sign' });
  const ours = nextCard({ stages: [stage({ actor: 'ops', bring: 'Keys', href: '/x', blockers: ['Call them'] })] } as never)!;
  assert.deepEqual([ours.yours, ours.bring, ours.left, ours.after, ours.href], [false, null, [], null, null]);   // our own notes stay with staff
  assert.equal(nextCard({ stages: [stage({ state: 'done' })] } as never), null);
});
