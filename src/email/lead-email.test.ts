import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leadEmail, sendLeadEmail, signName, type LeadEmailBrand } from './lead-email.ts';

const brand: LeadEmailBrand = { name: 'Brand', origin: 'https://brand.test', accent: '#123456', footer: 'Brand, Toronto' };

test('line breaks and paragraphs are kept, what was typed is never markup, signed with the first name', () => {
  const m = leadEmail(brand, { subject: ' Your\nquestion ', body: 'Hello Ann,\r\n\r\nYes <b>we</b> do.\nTwo lines.\n', from: 'Sam Lee' });
  assert.equal(m.subject, 'Your question');
  assert.match(m.html, /<p[^>]*>Hello Ann,<\/p>\n<p[^>]*>Yes &lt;b&gt;we&lt;\/b&gt; do\.<br>Two lines\.<\/p>/);
  assert.match(m.html, /Sam<br>Brand/); assert.doesNotMatch(m.html, /Lee|unsubscribe/i);
  assert.equal(m.text, 'Hello Ann,\n\nYes <b>we</b> do.\nTwo lines.\n\nSam\nBrand\n\n--\nbrand.test\nBrand, Toronto\n');
  assert.equal(signName('sam@example.test'), '');
});

test('sends once made; an empty message is refused before anything is sent; a refusal is shown as written, a fault goes up', async () => {
  const sent: Array<Record<string, unknown>> = [], base = { brand, id: 'l1', subject: 'Hi', body: 'Hello there', from: 'Sam' };
  assert.deepEqual(await sendLeadEmail({ ...base, send: async (p) => sent.push(p) }), { ok: true, message: 'Sent.' });
  assert.deepEqual(Object.keys(sent[0]!), ['id', 'subject', 'body', 'html', 'text']);
  assert.equal((await sendLeadEmail({ ...base, body: ' ', send: async (p) => sent.push(p) })).ok, false);
  assert.equal(sent.length, 1);
  assert.deepEqual(await sendLeadEmail({ ...base, send: async () => { throw Object.assign(new Error('That lead was not found.'), { code: 'P0001' }); } }), { ok: false, message: 'That lead was not found.' });
  await assert.rejects(() => sendLeadEmail({ ...base, send: async () => { throw new Error('socket closed'); } }));
});
