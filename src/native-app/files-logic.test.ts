import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasFile, isPicked, pickProblem, safeName, sizeText, uploadParts, utiOf, type Picked } from './files-logic.ts';
import { HANDOFF_MS, HANDOFF_PROBLEM, keptFor, readHandoff } from './handoff-logic.ts';

const pdf: Picked = { picked: true, uri: 'file:///cache/a.pdf', name: 'Board pack 2026.pdf', mime: 'application/pdf', size: 2048 };
test('a picked file is found in the form values and goes up by its uri, text as text', () => {
  assert.equal(isPicked(pdf), true); assert.equal(isPicked({ uri: 'x' }), false); assert.equal(isPicked('x'), false);
  assert.equal(hasFile({ title: 'x', file: pdf }), true); assert.equal(hasFile({ title: 'x', file: '' }), false);
  assert.deepEqual(uploadParts({ id: 'd1', title: 'T', ok: true, off: false, n: 3, file: pdf, gone: null }), [['id', 'd1'], ['title', 'T'], ['ok', 'on'], ['n', '3'], ['file', { uri: pdf.uri, name: 'Board-pack-2026.pdf', type: 'application/pdf' }]]);
});
test('the picker checks size and type before anything is sent', () => {
  const max = 20 * 1024 * 1024;
  assert.equal(pickProblem(1000, max, 'application/pdf', 'application/pdf'), null);
  assert.equal(pickProblem(max + 1, max, 'application/pdf', 'application/pdf'), 'The file is over 20 MB. Choose a smaller PDF.');
  assert.equal(pickProblem(10, max, 'image/png', 'application/pdf'), 'Only PDF files can be uploaded.');
  assert.equal(pickProblem(10, max, 'image/png', 'image/*'), null);
  assert.equal(pickProblem(0, max, 'application/pdf', 'application/pdf'), 'That file is empty. Choose another one.');
  assert.equal(sizeText(2048), '2 KB'); assert.equal(sizeText(3 * 1024 * 1024), '3.0 MB');
});
test('downloads keep a safe name and the right type for the share sheet', () => {
  assert.equal(safeName('../INV 1/2.pdf'), 'INV-1-2.pdf'); assert.equal(safeName(''), 'file');
  assert.equal(utiOf('application/pdf'), 'com.adobe.pdf'); assert.equal(utiOf('text/csv; charset=utf-8'), 'public.comma-separated-values-text');
});
const cb = /^https:\/\/(?:www\.)?brand\.example\.test\/app\/connect-callback\?([^#]*)/;
test('hand-off: the link back, and what the app kept', () => {
  const code = '4/0AbCdEf-ghIJ_kl';
  assert.deepEqual(readHandoff(`https://brand.example.test/app/connect-callback?code=${encodeURIComponent(code)}&state=abcdefghij12`, cb), { code, state: 'abcdefghij12' });
  assert.deepEqual(readHandoff('https://brand.example.test/app/connect-callback?problem=google&state=abcdefghij12', cb), { problem: 'google' });
  assert.deepEqual(readHandoff('https://brand.example.test/app/connect-callback?problem=other', cb), { problem: 'state' });
  assert.equal(readHandoff('https://brand.example.test/app/other?code=x&state=abcdefghij12', cb), null);
  assert.equal(readHandoff('https://evil.example.test/app/connect-callback?code=x&state=abcdefghij12', cb), null);
  assert.equal(readHandoff(null, cb), null);
  const now = 1_000_000_000_000;
  const raw = JSON.stringify({ state: 'abcdefghij12', keep: { f: 'flow', verifier: 'v' }, path: '/admin/seo', finish: 'finish_act', at: now });
  const k = keptFor(raw, { state: 'abcdefghij12' }, now + 1000);
  assert.ok(k.ok && k.kept.keep.verifier === 'v' && k.kept.finish === 'finish_act');
  assert.deepEqual(keptFor(raw, { state: 'zzzzzzzzzzzz' }, now), { ok: false, problem: 'mismatch' });
  assert.deepEqual(keptFor(raw, { state: 'abcdefghij12' }, now + HANDOFF_MS + 1), { ok: false, problem: 'state' });
  assert.deepEqual(keptFor(null, { state: 'abcdefghij12' }, now), { ok: false, problem: 'none' });
  for (const t of Object.values(HANDOFF_PROBLEM)) assert.ok(!/[\u2013\u2014]/.test(t));
});
