import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerEach, questionsIn, toldBeside } from './parts.ts';

// the words of the live tries of Jan 1 2027
export const TENT = 'I am new here: can I rent a tent for next weekend in Toronto, and what happens if it rains and I want to change the days?';
export const HOODIES = 'I need 40 hoodies with our logo on the back for a school event in three weeks. Can it be done in time, and can I see one before you print them all?';
export const FAMILIES = 'We are two families with a dog and a baby coming to Toronto in February. Which place would you suggest, and can we get in before noon?';
export const OFFICE = 'Our office has 12 windows on two floors and the gutters are full of leaves. Can one crew do both on a Saturday, and do we have to be there?';

test('each question of a message is found, in its own words', () => {
  assert.deepEqual(questionsIn(TENT), ['can I rent a tent for next weekend in Toronto', 'what happens if it rains and I want to change the days?']);
  assert.deepEqual(questionsIn(HOODIES), ['Can it be done in time', 'can I see one before you print them all?']);
  assert.deepEqual(questionsIn(FAMILIES), ['Which place would you suggest', 'can we get in before noon?']);
  assert.deepEqual(questionsIn(OFFICE), ['Can one crew do both on a Saturday', 'do we have to be there?']);
  assert.deepEqual(questionsIn('do you deliver to Milton and how much is it'), ['do you deliver to Milton', 'how much is it']);
  assert.deepEqual(questionsIn('I need gutter cleaning, is Friday ok?'), ['is Friday ok?']);
  assert.deepEqual(questionsIn('If I need a ladder, do you bring one?'), ['do you bring one?']);
});
test('one question stays one; a statement is none', () => {
  for (const t of ['What is the price of a shirt and a hat?', 'Do you ship to Alberta and Quebec?', 'How long does it take and cost?']) assert.equal(questionsIn(t).length, 1, t);
  for (const t of ['I need a quote for my house.', 'Thanks, that is all.', 'ok?', 'My name is Sam Lee, sam@example.test', 'The crew said it is fine and we are happy.']) assert.deepEqual(questionsIn(t), [], t);
  assert.ok(toldBeside(HOODIES, questionsIn(HOODIES)).startsWith('I need 40 hoodies'));
  assert.equal(toldBeside('Hi, do you ship to Alberta?', ['do you ship to Alberta?']), '');
});
test('a site with its own chat: every question is asked for, and what is open is named', async () => {
  const one = (q: string) => (/\bdogs?\b/.test(q) ? 'Pets depend on the place.' : /\bhours\b/.test(q) ? 'We are open 9 to 5.' : null);
  assert.deepEqual(await answerEach(FAMILIES, one), { reply: null, open: questionsIn(FAMILIES) });
  assert.deepEqual(await answerEach('Are dogs fine, and when can we get in?', one), { reply: 'Pets depend on the place.', open: ['when can we get in?'] });
  assert.deepEqual(await answerEach('Are dogs fine, and what are your hours?', one), { reply: 'Pets depend on the place.\n\nWe are open 9 to 5.', open: [] });
  assert.deepEqual(await answerEach('We come with a dog. Which place would you suggest?', one), { reply: 'Pets depend on the place.', open: ['Which place would you suggest?'] });
  assert.deepEqual(await answerEach('Are dogs fine?', one), { reply: 'Pets depend on the place.', open: [] });
  assert.deepEqual(await answerEach('Is the piano tuned?', one), { reply: null, open: ['Is the piano tuned?'] });
});
test('a short question, a fifth question and a short form are not lost; a very long text costs no time', () => {
  assert.deepEqual(questionsIn('Do you deliver to Milton? How much?'), ['Do you deliver to Milton?', 'How much?']);
  assert.equal(questionsIn('Do you deliver? Are you insured? Do you have dogs? Is parking available? Can my booking be moved?').length, 5);
  assert.deepEqual(questionsIn('How much is a tent, e.g. the large one?'), ['How much is a tent, e.g. the large one?']);
  const t = Date.now(); questionsIn(`is it${' '.repeat(100_000)}ok`); questionsIn('and '.repeat(30_000)); assert.ok(Date.now() - t < 1500);
});
