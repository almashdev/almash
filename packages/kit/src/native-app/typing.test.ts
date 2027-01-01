import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { amountText, pointTyped, typingFor } from './typing.ts';

test('a field that asks for one known thing gets its keyboard, every other field stays plain', () => {
  const of = (l: string) => typingFor(l).autoComplete;
  for (const l of ['Phone', 'Phone number', 'Phone (10 digits)', 'Mobile number (optional, with +1)', 'Mobile phone', 'Mobile (optional)', 'Phone (optional, the carrier asks for one)', 'Prefer a call? Your mobile number']) assert.equal(of(l), 'tel', l);
  for (const l of ['Email', 'Email *', 'Email address', 'Their email address', 'Your work email', 'Second contact email', 'e-Transfer email', 'Your email, for the receipt', 'Email (their link goes here)', 'Tell me when these dates open: your email']) assert.equal(of(l), 'email', l);
  assert.equal(of('Your full name'), 'name'); assert.equal(of('Postal code'), 'postal-code');
  for (const l of ['Name', "Seller's full name", 'Name, company or email', 'Sale code, name, email, phone, tracking, IMEI, model', 'Search by name, email or phone', 'An email address, or your Telegram', 'Phone key', 'Phone model', 'My iPhone', 'Email domain', 'Neighbourhood or postal area', 'Cost ($, optional)', '']) assert.equal(of(l), undefined, l);
});

test('a number field of a server page has a point on an iPhone: 12.50 can be typed', () => {
  const form = readFileSync(new URL('./rn/Blocks.tsx', import.meta.url), 'utf8');
  assert.match(form, /k === 'number' \? \{ keyboardType: 'decimal-pad'/);
});

test('a tap works the first time while the keyboard is up: every scroll view and list hands it on', () => {
  const dir = new URL('./rn/', import.meta.url), missed: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.tsx')))
    for (const [tag] of readFileSync(new URL(f, dir), 'utf8').matchAll(/<(?:Animated\.)?(?:ScrollView|FlatList(?:<T>)?|SectionList)(?= )[^\n]*/g))
      if (!/keyboardShouldPersistTaps="handled"|^<ScrollView \{\.\.\.q\}>/.test(tag)) missed.push(`${f}: ${tag.slice(0, 80)}`);
  assert.deepEqual(missed, [], 'without keyboardShouldPersistTaps the first tap only closes the keyboard');
});

test('12,50 typed on a phone that has a comma and no point stays 12.50, and a pasted 1,250 stays', () => {
  const typed = (keys: string) => [...keys].reduce((v, k) => pointTyped(v + k, v), '');
  assert.deepEqual(['12,50', '0,05', '12.50', '1250', '12\u066b5'].map(typed), ['12.50', '0.05', '12.50', '1250', '12.5']);
  assert.equal(pointTyped('1,250', ''), '1,250');
  assert.equal(pointTyped('1,25', '1,250'), '1,25');
  assert.match(readFileSync(new URL('./rn/ui.tsx', import.meta.url), 'utf8'), /'decimal-pad' && p\.onChangeText \? \{ onChangeText: [^}]+pointTyped\(t, p\.value\)/);
});

test('an amount with a decimal comma is never a hundred times too much', () => {
  assert.deepEqual(['12,50', '12,5', '$1,250', '1,250.00', '1 250,00', '-5,25', '1,234,567', '12.50', ''].map(amountText), ['12.50', '12.5', '1250', '1250.00', '1250.00', '-5.25', '1234567', '12.50', '']);
});
