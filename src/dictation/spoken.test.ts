import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayIn, numerals, spokenFields, type VoiceField } from './spoken.ts';

const NOW = new Date(2026, 11, 26, 10);
const form: VoiceField[] = [
  { id: 'name', label: 'Your name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'city', label: 'City', kind: 'text' },
  { id: 'day', label: 'Preferred date', kind: 'date' }, { id: 'budget', label: 'Budget (CAD)', kind: 'number' },
  { id: 'type', label: 'Type of home', kind: 'select', options: [{ value: '', label: 'Choose' }, { value: 'std', label: 'Condo' }, { value: 'plus', label: 'Condo townhouse' }, { value: 'house', label: 'House' }] },
  { id: 'notes', label: 'Notes', kind: 'long' }, { id: 'pw', label: 'Password', kind: 'password' }, { id: 'card', label: 'Card number', kind: 'text' }
];
const got = (raw: string, f = form) => Object.fromEntries(spokenFields(raw, f, NOW).finds.map((x) => [x.id, x.value]));

test('fields said by name are read by their kind', () => {
  assert.deepEqual(got('My name is Sam Example, phone 416 555 0100, city Toronto and my email is sam at example dot test. Preferred date January 5th, budget two hundred and fifty dollars, type of home condo townhouse, notes two bathrooms and a dog.'), {
    name: 'Sam Example', phone: '416-555-0100', city: 'Toronto', email: 'sam@example.test', day: '2027-01-05', budget: '250', type: 'plus', notes: 'Two bathrooms and a dog.' });
});
test('what can only mean one field is found without its name, and the words go in the description', () => {
  const words = 'I have a house, call me at 647-555-0199, next Monday works, about 300 dollars.';
  assert.deepEqual(got(words), { phone: '647-555-0199', day: '2026-12-28', budget: '300', type: 'house', notes: words });
});
test('two fields of one kind and two options are not guessed', () => {
  const two: VoiceField[] = [{ id: 'a', label: 'Start date', kind: 'date' }, { id: 'b', label: 'End date', kind: 'date' }, { id: 't', label: 'Size', kind: 'select', options: [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }] }];
  assert.deepEqual(got('tomorrow, small or large', two), {});
  assert.deepEqual(got('start date tomorrow end date December 30', two), { a: '2026-12-27', b: '2026-12-30' });
});
test('a password and a card number are never filled, and a card number said aloud is removed', () => {
  const r = spokenFields('password hunter two, card number 4242 4242 4242 4242', form, NOW);
  assert.deepEqual(r.finds.map((f) => f.id), ['notes']);
  assert.doesNotMatch(JSON.stringify(r), /4242/);
});
test('an amount is not read out of a phone number or half a number', () => {
  assert.equal(got('budget is not decided, call me on 416 555 0100').budget, undefined);
  assert.equal(got('budget 1.5 thousand dollars').budget, undefined);
  assert.equal(got('budget 5 grand').budget, undefined);
  assert.equal(got('budget 1.50 dollars').budget, '1.50');
});
test('numbers and days in words', () => {
  assert.equal(numerals('one thousand five hundred dollars'), '1500 dollars');
  assert.equal(numerals('one of them'), 'one of them');
  assert.equal(dayIn('Saturday', NOW), '2027-01-02');
  assert.equal(dayIn('February 30', NOW), null);
  assert.equal(dayIn('nothing here', NOW), null);
});
