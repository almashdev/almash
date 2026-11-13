import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dashLines, lintCopy, visibleText, DASH_RULES } from './copy-rules.ts';

test('dashes in visible copy are found; attributes, scripts and addresses are not copy', () => {
  const html = '<a href="/a—b">Go</a><script>var x="—"</script><p>Fast — and easy</p><p>2020–2021 &ndash; range</p>';
  const hits = lintCopy(visibleText(html));
  assert.deepEqual(hits.map((h) => h.rule).sort(), ['em dash', 'en dash']);
  assert.deepEqual(lintCopy(visibleText('<p>Fast, and easy</p>')), []);
});

test('JSON-LD stays in the text, other scripts do not', () => {
  assert.equal(lintCopy(visibleText('<script type="application/ld+json">{"name":"a—b"}</script>')).length, 1);
});

test('a business adds its own rules and ignored addresses', () => {
  const rules = [...DASH_RULES, { re: /\bAcme[\s-]+Co\b/, what: 'brand misspelled' }];
  const text = visibleText('<p>Welcome to Acme Co, hello@acme.example.test</p>', [/[\w.+-]+@acme\.example\.test/g]);
  assert.deepEqual(lintCopy(text, rules).map((h) => h.rule), ['brand misspelled']);
});

test('dashLines gives line numbers; a hyphen or a compact range is fine', () => {
  assert.deepEqual(dashLines('ok\nbad — here\nfine - here\nrange 1–2\nspaced 1 – 2'), [2, 5]);
});
