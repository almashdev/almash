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
