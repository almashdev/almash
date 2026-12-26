import test from 'node:test';
import assert from 'node:assert/strict';
import { columnsFor, contentMax, hingeFrame, pageTitle, widthClass } from './layout.ts';
test('width classes follow the website breakpoint', () => {
  assert.equal(widthClass(390), 'compact'); assert.equal(widthClass(768), 'medium'); assert.equal(widthClass(1180), 'expanded');
  assert.equal(contentMax('compact'), undefined); assert.equal(contentMax('medium'), 720); assert.equal(contentMax('medium', true), 1400); assert.equal(contentMax('compact', true), undefined); assert.equal(columnsFor('expanded'), 3);
});
test('a tablet and an open fold draw the large title over the column, a phone leaves it to the system', () => {
  for (const [width, height] of [[1032, 1376], [1376, 1032], [744, 1133], [900, 640]] as const) assert.equal(pageTitle({ width, height }), true);
  for (const [width, height] of [[402, 874], [874, 402], [375, 1032]] as const) assert.equal(pageTitle({ width, height }), false);
});
test('hinge frames keep content on the larger screen', () => {
  const win = { width: 1800, height: 1200 };
  assert.deepEqual(hingeFrame(win, { x: 880, y: 0, width: 40, height: 1200 }), { left: 0, right: 920, top: 0, bottom: 0 });
  assert.deepEqual(hingeFrame(win, { x: 700, y: 0, width: 40, height: 1200 }), { left: 740, right: 0, top: 0, bottom: 0 });
  assert.deepEqual(hingeFrame({ width: 1000, height: 1800 }, { x: 0, y: 900, width: 1000, height: 30 }), { left: 0, right: 0, top: 0, bottom: 900 });
  assert.equal(hingeFrame(win, null), null);
  assert.equal(hingeFrame(win, { x: 10, y: 10, width: 20, height: 20 }), null);
});
