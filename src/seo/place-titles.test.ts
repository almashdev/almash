import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadWorldPlaces, type WorldPlace } from '../world-places/index.ts';
import { onePerTown, placeNames, placeTitle } from './place-titles.ts';

const all = loadWorldPlaces(path.join(import.meta.dirname, '../../data/world-places')).all();
const { places, twins } = onePerTown(all.filter((r) => r.feature === 'country' || r.feature === 'region' || r.country === 'CA'));
const names = placeNames(places);

test('a town listed twice is one place, and the second entry has a place to move to', () => {
  const have = new Set(places.map((p) => p.slug));
  assert.ok(twins.size > 0);
  for (const [from, to] of twins) { assert.ok(!have.has(from)); assert.ok(have.has(to)); }
});
test('no two places share a name, and a plain name stands only where one place has it', () => {
  const seen = new Map<string, string>(); let twice = 0;
  for (const p of places) for (const n of names.get(p.slug)!) { if (seen.has(n) && seen.get(n) !== p.slug) twice++; seen.set(n, p.slug); }
  assert.equal(twice, 0);
  assert.deepEqual(names.get('canada'), ['Canada']);
});
test('a title has 20 characters or more, nearly always at most 60, and is different for every place', () => {
  for (const cores of [['Phones'], ['Sell My iPhone 13'], ['Sell My Samsung Galaxy S25 Ultra 256GB Like New', 'Sell Galaxy S25 Ultra 256GB', 'Galaxy S25 Ultra 256GB']]) {
    const seen = new Set<string>(); let same = 0, over = 0;
    for (const p of places) { const t = placeTitle(cores, names.get(p.slug)!, ': Prices and How It Works'); assert.ok(t.length >= 20 && t.length <= 130, `${t.length} ${t}`); if (t.length > 60) over++; if (seen.has(t)) same++; seen.add(t); }
    assert.equal(same, 0, cores[0]); assert.ok(over <= places.length / 20, `${cores[0]}: ${over} of ${places.length} over 60`);
  }
});
test('a page with no place', () => {
  assert.equal(placeTitle(['Fees'], null, ': What You Pay Today'), 'Fees: What You Pay Today');
  assert.equal(placeTitle(['A very long heading that does not fit in a title of sixty letters', 'A heading that does fit'], null, ''), 'A heading that does fit');
});
