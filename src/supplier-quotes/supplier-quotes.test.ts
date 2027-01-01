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
test('what is not one clear price for one piece is left for the person', () => {
  for (const s of ['Price: 1 250 USD each', 'Price USD 1 250 per piece', "USD 1'250 each", 'USD 2.50 - 3.00 each', 'USD 2.50 to 3.00 per piece', 'Unit price 2.50~3.00 USD', '500 pcs USD 3.00 each, 1000 pcs 2.50 each', 'USD 12k per piece', 'Price for 100 pcs: USD 250',
    'USD 250 per 100 pcs', 'USD 2.50 per 100 pieces', 'USD 30 per dozen']) { const r = readQuote(s, at); assert.equal(r.unit_price, null, s); assert.match(r.problems[0]!, /two ways|Several/, s); }
  for (const [s, n] of [['Price for 500 pcs: USD 1.25 each', 1.25], ['USD 1.25/pc', 1.25], ['Unit price: USD 1.25, MOQ 500', 1.25], ['USD 1,250.00 each', 1250], ['CAD 9.00 each for 100', 9], ['Size 2.5 cm, USD 3.00 each', 3]] as const) assert.equal(readQuote(s, at).unit_price, n, s);
  assert.equal(readQuote('USD 1.00 each, MOQ 1k pcs', at).moq, null);
  assert.equal(readQuote('USD 5.00 each, including tax', at).unit_price, null);
});
test('work: the price before tax, or none', () => {
  const w = (s: string) => readQuote(s, { ...at, work: true });
  assert.equal(w('Subtotal CAD 1,000\nHST CAD 130\nTotal CAD 1,130').unit_price, 1000);
  assert.equal(w('Total CAD 1,130 including HST').unit_price, null);
  assert.match(w('HST CAD 130\nTotal CAD 1,130').problems[0]!, /includes tax/);
  assert.equal(w('We can do it for CAD 600 plus HST').unit_price, 600);
  assert.equal(w('CAD 600 for 3 windows').unit_price, 600);
});
test('a new price never stands beside the currency or terms of an old one', () => {
  const old = { ...startVals(null), unit_price: '4', currency: 'CAD', price_terms: 'ddp', moq: '50', notes: 'Ask Pat' };
  const v = fillRead(old, readQuote('New unit price: $3.10 each', at), [], new Set(), old);
  assert.deepEqual([v.unit_price, v.currency, v.price_terms, v.moq, v.notes], ['3.1', '', '', '', 'Ask Pat']);
  const a = fillRead(startVals(null), readQuote('CAD 9.00 each, lead time 5 days', at), [], new Set(), startVals(null)), b = fillRead(a, readQuote('CAD 9.00 each for 100\nCAD 8.00 each for 500', at), [], new Set(), startVals(null));
  assert.deepEqual([a.unit_price, b.unit_price, b.lead_time], ['9', '', '']);
  assert.equal(fillRead(old, readQuote('Lead time 5 days', at), [], new Set(), old).unit_price, '4', 'a message with no price changes no price');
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
  const v = fillRead({ ...startVals(null), unit_price: '2.90' }, r, [known], new Set(['unit_price']), startVals(null));
  assert.deepEqual([v.supplier, v.unit_price, v.currency], [`printer:${known.ref}`, '2.90', 'CAD']);
  const p = quotePayload(v, { item: 'i', quote: null, asked: ['moq', 'unit_price'], work: false, source: 's' });
  assert.deepEqual([p.kind, p.ref, p.asked, p.item_id], ['printer', known.ref, ['moq'], 'i']);
  assert.equal(quotePayload({ ...v, unit_price: '' }, { item: 'i', quote: null, asked: ['unit_price'], work: false, source: '' }).currency, '');
  assert.deepEqual(missing(startVals(null), true).map(([k]) => k), ['unit_price', 'lead_time']);
});
test('the route: who, from where, which file, and a refused quote leaves no file', async () => {
  const store = new MemoryStore(), calls: Array<[string, string, Record<string, unknown>]> = []; let refuse = false, lost = false;
  const h = createSupplierQuotes<string>({ store: () => store, isRefusal: (e) => (e as Error).name === 'Refused', crossSite: (r) => r.headers.get('sec-fetch-site') === 'cross-site',
    door: async <T>(_: string, kind: string, name: string, p: Record<string, unknown>) => { calls.push([kind, name, p]); if (lost) throw new Error('connection lost'); if (refuse) throw Object.assign(new Error('Choose the supplier.'), { name: 'Refused' }); return (name === 'sourcing_file' ? { key: [...store.files.keys()][0] } : { ok: true }) as T } });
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
  refuse = false; lost = true;
  assert.equal((await h(form('%PDF-1.4 z', 'application/pdf'), 'a')).status, 500);
  assert.equal(store.files.size, 2, 'the save may have worked: its file stays');
});
