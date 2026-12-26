import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEEP_MS, KEEP_PREFIX, cleanKept, keepable, mergeKept, neverKept, pruneKept, readKept, writeKept } from './keep-rules.ts';

const store = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };

test('passwords, codes, cards, files, bot tokens, traps and signatures are never kept; ordinary fields are', () => {
  for (const f of [{ type: 'password' }, { type: 'file' }, { type: 'hidden' }, { name: 'code' }, { name: 'otp' }, { name: 'signInCode' }, { name: 'cardNumber' }, { name: 'card_cvc' }, { name: 'cf-turnstile-response' }, { name: 'csrf_token' }, { name: 'company_website' },
    { name: 'signature' }, { id: 'honeypot' }, { name: 'x', autocomplete: 'section-a cc-number' }, { name: 'x', autocomplete: 'one-time-code' }]) assert.equal(neverKept(f), true, JSON.stringify(f));
  for (const name of ['name', 'email', 'phone', 'message', 'postal_code', 'promo_code', 'shipping', 'spinning', 'website', 'company']) assert.equal(neverKept({ name, type: 'text' }), false, name);
  assert.equal(keepable('data:image/png;base64,AAAA'), false);
  assert.equal(keepable(new Date()), false);
  assert.deepEqual(cleanKept({ name: 'A', password: 'x', items: [{ qty: 2, art: new Date(), signature: 'y' }], pic: 'data:image/png;base64,A' }), { name: 'A', items: [{ qty: 2 }] });
});

test('what was typed comes back over the start values; a start value the page changed since wins; a dropped field stays out', () => {
  assert.deepEqual(mergeKept({ name: '', days: 3, kind: 'b' }, { v: { name: 'Ann', days: 5, kind: 'a2', old: 1 }, b: { name: '', days: 3, kind: 'a', old: 0 } }), { name: 'Ann', days: 5, kind: 'b' });
  assert.equal(mergeKept(0, { v: 2, b: 0 }), 2);
  assert.equal(mergeKept(1, { v: 2, b: 0 }), 1);
  assert.deepEqual(mergeKept<string[]>([], { v: ['a'], b: [] }), ['a']);
});

test('kept for a day, then gone; a sent form leaves nothing; a broken entry or a refusing browser is as if nothing was kept', () => {
  const s = store(), f = { name: { v: 'Ann', b: '' } };
  writeKept('a', f, s, 1000);
  assert.deepEqual(readKept('a', s, 1000 + KEEP_MS - 1)?.f, f);
  writeKept('b', f, s, 1000); s.setItem('other', 'x');
  pruneKept(s, 1000 + KEEP_MS);
  assert.deepEqual([...s.m.keys()], ['other']);
  writeKept('a', f, s); writeKept('a', {}, s);
  assert.equal(s.getItem(KEEP_PREFIX + 'a'), null);
  s.setItem(KEEP_PREFIX + 'c', '{'); assert.equal(readKept('c', s), null);
  const no = { ...store(), setItem() { throw new Error('full'); }, getItem(): string { throw new Error('refused'); } };
  writeKept('a', f, no); assert.equal(readKept('a', no), null);
  assert.equal(readKept('a'), null);
});

test('bank, identity and wallet fields are never kept; ordinary ones that look a little like them are', () => {
  for (const name of ['account_number', 'accountNo', 'bank_account', 'transit_number', 'routingNumber', 'swift', 'licence_number', 'license', 'passport', 'date_of_birth', 'dob', 'tax_id', 'seedPhrase', 'private_key', 'mnemonic', 'mfa', 'totp']) assert.equal(neverKept({ name }), true, name);
  for (const name of ['account_type', 'name', 'date', 'pickup_date', 'postal_code', 'message', 'quantity']) assert.equal(neverKept({ name }), false, name);
});
