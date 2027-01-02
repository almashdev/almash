import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMenu } from './rules.ts';

test('a short menu with a group passes', () => {
  assert.deepEqual(validateMenu([{ label: 'Rent', href: '/rent', children: [{ label: 'Cars', href: '/cars' }, { label: 'Boats', href: '/boats' }] }, { label: 'FAQ', href: '/faq' }]), []);
});
test('a group page may repeat as its first child', () => {
  assert.deepEqual(validateMenu([{ label: 'Learn', href: '/guide', allLabel: 'Overview', children: [{ label: 'Guide', href: '/guide' }, { label: 'Blog', href: '/blog' }] }]), []);
});
test('too many items, duplicates, one-child groups, outside links and forbidden pages fail', () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ label: `L${i}`, href: `/p${i}` }));
  assert.match(validateMenu(many).join(), /8 top-level/);
  assert.match(validateMenu([{ label: 'A', href: '/a' }, { label: 'B', href: '/a/' }]).join(), /already used/);
  assert.match(validateMenu([{ label: 'A', href: '/a', children: [{ label: 'X', href: '/x' }] }]).join(), /two or more/);
  assert.match(validateMenu([{ label: 'A', href: 'https://x.com' }]).join(), /path on this site/);
  assert.match(validateMenu([{ label: 'Shops', href: '/for-print-shops' }], { forbid: [/print-shops/] }).join(), /forbidden/);
});
