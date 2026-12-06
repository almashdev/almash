import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blockIds, makeCtx, placeBoard, sunTimes, ontarioOffset, hhmm } from './index.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'pd-'));
writeFileSync(path.join(dir, 'census.json'), JSON.stringify({ id: 'census', source: { name: 'Test census', url: 'https://example.test/c' }, rows: { 'city-a': { population: 12345, growth: 4.2, ownerShare: 61.5, dwellingShare: { Detached: 70, Apartment: 30 } } } }));
const place = { slug: 'hood-1', name: 'Hood One', lat: 43.65, lng: -79.38, kind: 'neighbourhood', parent: 'city-a' };


test('place data layer: shows only blocks with data, labels a parent figure, and cites every source', () => {
  const b = placeBoard(makeCtx(place, [], dir), blockIds());
  const ids = b.sections.map((s) => s.id);
  assert.ok(ids.includes('people')); assert.ok(ids.includes('dwellings')); assert.ok(ids.includes('daylight'));
  assert.ok(!ids.includes('climate')); assert.ok(!ids.includes('income'));
  assert.ok(b.sections.find((s) => s.id === 'people')!.paras[0].includes('wider area'));
  assert.ok(b.sources.map((s) => s.name).includes('Test census'));
});
test('place data layer: hides every data block when no dataset exists', () => {
  const b = placeBoard(makeCtx({ ...place, parent: null }, [], dir), blockIds());
  assert.deepEqual(b.sections.map((s) => s.id), ['daylight']);
});
test('place data layer: rejects an unknown block id', () => { assert.throws(() => placeBoard(makeCtx(place, [], dir), ['nope'])); });
test('place data layer: daylight for Toronto is plausible, June day about 15 h, December about 9 h', () => {
  const j = new Date(Date.UTC(2026, 5, 21)); const d = new Date(Date.UTC(2026, 11, 21));
  const a = sunTimes(43.65, -79.38, j, ontarioOffset(j))!; const z = sunTimes(43.65, -79.38, d, ontarioOffset(d))!;
  assert.ok((a.set - a.rise) / 60 > 15); assert.ok((a.set - a.rise) / 60 < 15.5);
  assert.ok((z.set - z.rise) / 60 > 8.7); assert.ok((z.set - z.rise) / 60 < 9.3);
  assert.match(hhmm(a.rise), /^5:\d\d$/);
});
