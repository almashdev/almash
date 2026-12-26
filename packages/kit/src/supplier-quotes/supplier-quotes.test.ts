import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../storage/s3.ts';
import { bestText, dayIn, fillRead, missing, priceText, quotePayload, readQuote, startVals, totalText, type QuoteSupplier } from './index.ts';
import { createSupplierQuotes } from './server.ts';

const at = { today: '2026-12-26' };
test('an email is read, and nothing is guessed', () => {
  const r = readQuote('Hi, thanks for your message.\nQuotation date: Dec 20, 2026\nUnit price USD 1.25 per piece EXW, MOQ 500 pcs. Shipping by sea USD 180.\nLead time 15-20 days. We accept T/T. No Alipay. Credit cards are fine.\n\nOn Dec 1 someone wrote:\n> can you do USD 1.00?', at);
  assert.deepEqual([r.unit_price, r.currency, r.price_terms, r.moq, r.lead_time, r.quoted_on, r.card, r.problems], [1.25, 'USD', 'exw', 500, '15-20 days', '2026-12-20', 'yes', []]);
  assert.match(r.shipping!, /USD 180/);
  assert.equal(r.other_payment, 'Bank transfer');
  assert.deepEqual(readQuote('Price $4.50 each', at).problems, ['The currency is not named: choose it.']);
  const many = readQuote('CAD 9.00 each for 100\nCAD 8.00 each for 500', at);
  assert.equal(many.unit_price, null); assert.match(many.problems[0]!, /Several prices: 9, 8/);
  assert.equal(readQuote('Would CAD 5 each work?', at).unit_price, null);
  assert.match(readQuote('CAD 1,250 each, freight 1.250,00 CAD', at).problems[0]!, /two ways/);
});
test('a piece of work: its price is the total', () => {
  const r = readQuote('Power washing CAD 600.00\nWindows CAD 300.00\nSubtotal CAD 900.00\nTotal CAD 900.00\nDeposit CAD 200.00', { ...at, work: true });
  assert.deepEqual([r.unit_price, r.currency], [900, 'CAD']);
});
test('a day that could be two days is left out', () => {
  assert.deepEqual(['2026-09-14', 'Sep 14, 2026', '14 September 2026', '14/09/2026', '03/04/2026', '31 Feb 2026', 'none'].map(dayIn), ['2026-09-14', '2026-09-14', '2026-09-14', '2026-09-14', null, null, null]);
});
test('the words of a price', () => {
  const q = { unit_price: 2.4375, currency: 'CAD', moq: 500 };
  assert.equal(priceText(q), 'CAD 2.4375');
  assert.equal(totalText(q, 200), 'CAD 1,218.75 for 500');
  assert.equal(totalText(q, 1000), 'CAD 2,437.50 for 1,000');
  assert.equal(totalText(q, null), null);
  assert.equal(bestText({ moq: null }, { quantity: 5, work: false }), 'Lowest price, smallest order not known');
  assert.equal(bestText({ moq: null }, { quantity: null, work: true }), 'Lowest price');
});
test('the form: what was typed stays, a known supplier is chosen, our own one goes by its reference', () => {
  const known: QuoteSupplier = { id: null, kind: 'printer', ref: '00000000-0000-4000-8000-000000000001', name: 'Birch Press', url: null, contact_name: null, contact_email: null, contact_phone: null, card: 'not_asked', other_payment: null, next_action: null, next_action_on: null, notes: null, quotes: 0 };
  const r = readQuote('Birch Press\nCAD 3.00 each', { ...at, suppliers: [known] });
  const v = fillRead({ ...startVals(null), unit_price: '2.90' }, r, [known], new Set(['unit_price']));
  assert.deepEqual([v.supplier, v.unit_price, v.currency], [`printer:${known.ref}`, '2.90', 'CAD']);
  const p = quotePayload(v, { item: 'i', quote: null, asked: ['moq', 'unit_price'], work: false, source: 's' });
  assert.deepEqual([p.kind, p.ref, p.asked, p.item_id], ['printer', known.ref, ['moq'], 'i']);
  assert.equal(quotePayload({ ...v, unit_price: '' }, { item: 'i', quote: null, asked: ['unit_price'], work: false, source: '' }).currency, '');
  assert.deepEqual(missing(startVals(null), true).map(([k]) => k), ['unit_price', 'lead_time']);
});
test('the route: who, from where, which file, and a refused quote leaves no file', async () => {
  const store = new MemoryStore(), calls: Array<[string, string, Record<string, unknown>]> = []; let refuse = false;
  const h = createSupplierQuotes<string>({ store: () => store, isRefusal: (e) => (e as Error).name === 'Refused', crossSite: (r) => r.headers.get('sec-fetch-site') === 'cross-site',
    door: async <T>(_: string, kind: string, name: string, p: Record<string, unknown>) => { calls.push([kind, name, p]); if (refuse) throw Object.assign(new Error('Choose the supplier.'), { name: 'Refused' }); return (name === 'sourcing_file' ? { key: [...store.files.keys()][0] } : { ok: true }) as T } });
  const json = (b: object, head = {}) => new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json', ...head }, body: JSON.stringify(b) });
  const form = (bytes: string, type: string) => { const f = new FormData(); f.set('quote', JSON.stringify({ item_id: 'x', file_key: 'quotes/2026/01/other.pdf' })); f.set('file', new File([bytes], 'q', { type })); return new Request('https://example.test/api', { method: 'POST', body: f }) };
  assert.equal((await h(json({ what: 'item' }), null)).status, 401);
  assert.equal((await h(json({ what: 'item' }, { 'sec-fetch-site': 'cross-site' }), 'a')).status, 403);
  assert.equal((await h(json({ what: 'drop' }), 'a')).status, 400);
  assert.equal((await h(json({ what: 'constructor' }), 'a')).status, 400);
  await h(json({ what: 'quote', file_key: 'quotes/2026/01/other.pdf' }), 'a');
  assert.deepEqual(calls.at(-1), ['staff_do', 'sourcing_quote_save', {}], 'a browser cannot say where a file is kept');
  assert.equal((await h(form('<script>', 'image/png'), 'a')).status, 415);
  assert.equal((await h(form('%PDF-1.4 x', 'application/pdf'), 'a')).status, 200);
  assert.match(String(calls.at(-1)![2].file_key), /^quotes\/\d{4}\/\d\d\/[0-9a-f-]{36}\.pdf$/);
  assert.equal((await h(new Request('https://example.test/api?file=1'), 'a')).headers.get('content-type'), 'application/pdf');
  refuse = true;
  const no = await h(form('%PDF-1.4 y', 'application/pdf'), 'a');
  assert.deepEqual([no.status, ((await no.json()) as { message: string }).message, store.files.size], [422, 'Choose the supplier.', 1]);
});
