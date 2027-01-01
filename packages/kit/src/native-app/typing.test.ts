import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { typingFor } from './typing.ts';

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
