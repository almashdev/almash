import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { amountShown, amountText, labelKeys, typingFor } from './typing.ts';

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

test('an amount typed key by key: the field shows the keys, the page holds the number', () => {
  const type = (text: string) => { let keys = '', value = ''; for (const k of text) { keys = amountShown(keys, value) + k; value = amountText(keys); } return [amountShown(keys, value), value]; };
  const cases: Record<string, string> = { '12,50': '12.50', '1,250': '1250', '1,250.50': '1250.50', '1,250,000': '1250000', '0,005': '0.005', ',005': '.005', '12.50': '12.50', '1250': '1250' };
  for (const [keys, value] of Object.entries(cases)) assert.deepEqual(type(keys), [keys, value]);
  assert.equal(amountShown('12,50', ''), '', 'a page that clears the field wins');
  assert.equal(amountShown('12,50', '99'), '99', 'a page that fills the field in wins');
  const ui = readFileSync(new URL('./rn/ui.tsx', import.meta.url), 'utf8');
  assert.match(ui, /keyboardType !== 'decimal-pad'/); assert.match(ui, /\{\.\.\.p\} \{\.\.\.amount\}/);
});

test('an amount is never a hundred or a thousand times wrong', () => {
  const cases: Record<string, string> = { '12,50': '12.50', '12,5': '12.5', '$1,250': '1250', '1,250.00': '1250.00', '1 250,00': '1250.00', '1.250,50': '1250.50', '1.234.567,89': '1234567.89', '-5,25': '-5.25', '-1,250': '-1250', '1,234,567': '1234567', '0,005': '0.005', '1,2345': '1.2345', '12\u066b5': '12.5', '12.50': '12.50', '': '' };
  for (const [typed, want] of Object.entries(cases)) assert.equal(amountText(typed), want, typed);
});

test('a form that says "default" for every plain field still gets digits for a phone number', () => {
  const phone = 'Mobile number (optional, with +1)';
  for (const keyboardType of ['default', undefined]) {
    assert.deepEqual(labelKeys({ label: phone, keyboardType }), { keyboardType: 'phone-pad' });
    assert.deepEqual(labelKeys({ label: 'Email address', keyboardType }), { keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false });
    assert.deepEqual(labelKeys({ label: "Seller's full name", keyboardType }), {});
  }
  assert.deepEqual(labelKeys({ label: phone, keyboardType: 'number-pad' }), {});
  assert.deepEqual(labelKeys({ label: 'Email', multiline: true }), {});
  assert.match(readFileSync(new URL('./rn/ui.tsx', import.meta.url), 'utf8'), /\{\.\.\.p\} \{\.\.\.amount\} \{\.\.\.labelKeys\(p\)\}/);
});
