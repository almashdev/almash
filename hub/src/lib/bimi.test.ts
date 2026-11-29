import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The BIMI logo (public/bimi.svg): SVG Tiny PS 1.2, square, solid background, with a title and a description, and nothing
// the profile forbids (scripts, images, external references, gradients, styles).
const svg = readFileSync(new URL('../../public/bimi.svg', import.meta.url), 'utf8');
test('the BIMI logo is a square SVG Tiny PS 1.2 with a solid background, title and desc', () => {
  assert.match(svg, /<svg [^>]*version="1\.2"/);
  assert.match(svg, /baseProfile="tiny-ps"/);
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.match(svg, /<title>[^<]+<\/title>/);
  assert.match(svg, /<desc>[^<]+<\/desc>/);
  assert.match(svg, /<rect width="64" height="64" fill="#[0-9A-Fa-f]{6}"\/>/);
  assert.doesNotMatch(svg, /<script|<image|<style|gradient|href=|xlink|onload|<use|<a /i);
  assert.ok(svg.length < 32 * 1024);
});
