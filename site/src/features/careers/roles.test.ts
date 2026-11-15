import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockFor, countryByCode, countryBySlug, COUNTRIES } from './countries.ts';
import { DEFAULT_RULES, gate, likeness, roleFacts, type Role } from './roles.ts';

const at = new Date('2026-11-13T15:00:00Z');
const role = (o: Partial<Role> = {}): Role => ({ slug: 'support-lead', business: 'almash', business_name: 'Almash', title: 'Support Lead', summary: 'Answers customers for every Almash company and keeps each record complete and tidy.',
  duties: ['Answer calls, texts and chats on the shared line', 'Handle bookings, orders and jobs', 'Dispatch field work', 'Keep records complete'], requirements: ['Prior experience', 'Good spoken English'],
  work_mode: 'remote', employment: 'Full time', hours: 'Ten hours a day', schedule: 'Six days a week', pay: null, applicant_countries: ['PH', 'CA'], brands: ['CleanGuys', 'Zillions'],
  process: ['Apply', 'AI video interview', 'Short interview', 'Hire'], posted_at: '2026-11-13T00:00:00Z', updated_at: '2026-11-13T00:00:00Z', ...o });

test('country slugs and codes are unique and resolve', () => {
  assert.equal(new Set(COUNTRIES.map((c) => c.slug)).size, COUNTRIES.length);
  assert.equal(new Set(COUNTRIES.map((c) => c.code)).size, COUNTRIES.length);
  assert.equal(countryBySlug('philippines')?.code, 'PH');
  assert.equal(countryByCode('ca')?.name, 'Canada');
});

test('the Toronto day on the Manila clock is thirteen hours ahead in November', () => {
  const k = clockFor(countryByCode('PH')!, at);
  assert.equal(k.diffHours, 13);
  assert.equal(k.localDay, '22:00 to 07:00');
  assert.equal(k.overlapHours, 0);
  assert.equal(clockFor(countryByCode('CA')!, at).overlapHours, 9);
});

test('a missing fact drops its line, never a filler', () => {
  const labels = roleFacts(role(), undefined, at).map((f) => f.label);
  assert.ok(!labels.includes('Pay'));
  assert.ok(roleFacts(role({ pay: 'Set by the owner' }), undefined, at).some((f) => f.label === 'Pay'));
});

test('likeness is 1 for the same text and low for different text', () => {
  const a = 'one two three four five six seven eight nine ten';
  assert.equal(likeness(a, a), 1);
  assert.ok(likeness(a, 'red orange yellow green blue indigo violet black white grey') < 0.1);
});

test('the gate fails a thin role and says why; a role closed in a country never passes there', () => {
  const thin = role({ duties: [], requirements: [], hours: null, schedule: null, brands: [] });
  const g = gate(thin, [thin], undefined, DEFAULT_RULES, at);
  assert.equal(g.pass, false);
  assert.ok(g.reasons.length > 0);
  const closed = gate(role(), [role()], countryByCode('IN')!, DEFAULT_RULES, at);
  assert.ok(closed.reasons.some((r) => r.includes('not open')));
});

test('a fact every sibling states word for word does not count', () => {
  const a = role(), b = role({ slug: 'sales', title: 'Sales', hours: null, schedule: null, employment: 'Commission only' });
  const g = gate(a, [a, b], undefined, { ...DEFAULT_RULES, minWords: 1 }, at);
  // process, work mode, brands and countries are the same on both; hours, schedule and type are this page's own
  assert.equal(g.facts, 3);
  assert.equal(gate(a, [a], undefined, { ...DEFAULT_RULES, minWords: 1 }, at).facts, 7);
});

test('with the gate switched off every real page may be indexed', () => {
  assert.equal(gate(role({ duties: [] }), [], undefined, { ...DEFAULT_RULES, on: false }, at).pass, true);
});
