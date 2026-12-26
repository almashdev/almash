import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPresence } from './growth-check.ts';
import { GROWTH_POSTS } from '../../content/growth-posts.ts';

const words = 'A long article about shops in the area. '.repeat(30);
const read = (html: string, kind = 'backlink', status = 200) => readPresence({ kind, site: 'https://www.shop.example.test', status, html });

test('a page is gone, has our link, lost it, or cannot be read', () => {
  assert.equal(read('', 'backlink', 404), 'gone');
  assert.equal(read('', 'directory', 410), 'gone');
  assert.equal(read(words, 'backlink', 403), 'unreadable');
  assert.equal(read(`<p>${words}</p><a rel="x" href="https://shop.example.test/x">us</a>`), 'same');
  assert.equal(read(`<p>${words}</p> see shop.example.test`), 'no_link');
  assert.equal(read(`<p>${words}</p><a href="https://myshop.example.test/">other</a>`), 'no_link');
  assert.equal(read(`<p>${words}</p><a href="https://shop.example.test.evil.test/">other</a>`), 'no_link');
  assert.equal(read(`<div id="root"></div><script>${words}</script>`), 'unreadable');
});

test('an answer we published has no link: its page only has to stand', () => {
  assert.equal(read(`<main>${words}</main>`, 'post'), 'same');
  assert.equal(read('<div id="root"></div>', 'post'), 'unreadable');
  assert.equal(read('', 'post', 404), 'gone');
});

test('a hostile page takes no time', () => {
  const at = Date.now();
  for (const h of ['<'.repeat(3e6), '<script'.repeat(4e5), 'href='.repeat(6e5), 'shop.'.repeat(6e5)]) read(h);
  assert.ok(Date.now() - at < 3000);
});

test('a listing without our site on it is for a person to look at, never called lost', () => {
  assert.equal(read(`<p>${words}</p> shop.example.test`, 'directory'), 'same');
  assert.equal(read(words, 'profile'), 'unreadable');
});

test('every ready post has its own code, says who wrote an answer, names no price, and links only to its own site', () => {
  assert.equal(new Set(GROWTH_POSTS.map((p) => `${p.business} ${p.code}`)).size, GROWTH_POSTS.length);
  for (const p of GROWTH_POSTS) {
    assert.match(p.code, /^[a-z0-9-]{3,60}$/);
    assert.doesNotMatch(p.body, /\$\d|\u2014|https?:/, p.code);
    if (p.kind === 'answer') assert.match(p.body, /^I work at /, p.code);
    else assert.match(p.body, /\{site\}/, p.code);
  }
});
