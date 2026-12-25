import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brandPins, mergeMaps, stateOf, type MapPart } from './live-map.ts';
import { BIZ_COLOURS } from './ui/brands.ts';

const A = { slug: 'ajar', name: 'Ajar', public_url: 'https://ajar.example.test/' }, B = { slug: 'boook', name: 'Boook', public_url: 'https://boook.example.test' };
const pin = (o: object) => ({ id: 'visit:1', kind: 'visitor', lat: 43.65, lng: -79.38, city: 'Toronto', live: true, path: '/', ...o });
const raw = (o: object) => ({ at: '2026-12-25T10:00:00Z', stale: false, live_now: 1, today: 2, days: [{ day: '2026-12-24', n: 3 }, { day: '2026-12-25', n: 2 }], unplaced: 0, pins: [pin({})], ...o });

test('REQ-112: pins of two brands keep apart: own id, name, colour and a link into the brand itself', () => {
  const parts: MapPart[] = [{ brand: A, state: 'ok', data: brandPins(A, raw({ pins: [pin({ kind: 'lead', id: 'lead:7', href: '/staff/leads/7', brand: 'Someone else', colour: '#000000' })] })) }, { brand: B, state: 'ok', data: brandPins(B, raw({ at: '2026-12-25T09:59:00Z', stale: true, days: [{ day: '2026-12-25', n: 5 }] })) }];
  const m = mergeMaps(parts);
  assert.deepEqual(m.pins.map((p) => [p.id, p.brand, p.colour, p.href]), [['ajar:lead:7', 'Ajar', BIZ_COLOURS.ajar, 'https://ajar.example.test/staff/leads/7'], ['boook:visit:1', 'Boook', BIZ_COLOURS.boook, null]]);
  assert.deepEqual([m.live_now, m.today, m.stale, m.at], [2, 4, true, '2026-12-25T09:59:00Z']);
  assert.deepEqual(m.days, [{ day: '2026-12-24', n: 3 }, { day: '2026-12-25', n: 7 }]);
});
test('REQ-112: a link that leaves the brand is dropped, and an answer that is not a map is not used', () => {
  assert.equal(brandPins(A, raw({ pins: [pin({ href: 'https://evil.example.test/x' })] }))!.pins[0]!.href, null);
  assert.equal(brandPins(A, { rows: [] }), null);
  assert.equal(brandPins(A, null), null);
});
test('REQ-112: a brand without the route is not connected yet, a slow one is only down, and no brand at all is an empty map', () => {
  assert.deepEqual([{ status: 404, code: 'not_found' }, { status: 0, code: 'no_key' }, { status: 403, code: 'forbidden' }, { status: 0, code: 'timeout' }, { status: 500, code: 'http_500' }].map(stateOf), ['none', 'none', 'closed', 'down', 'down']);
  assert.deepEqual(mergeMaps([{ brand: A, state: 'none', data: null }]).pins, []);
});
test('REQ-112: the pins have the colours of the dots beside the names, and only the businesses of the hub', () => {
  const css = readFileSync(new URL('../app/hub.css', import.meta.url), 'utf8');
  assert.deepEqual(Object.fromEntries([...css.matchAll(/\[data-biz="([a-z]+)"\] \{ --dot: (#[0-9a-f]{6}); \}/g)].slice(0, 8).map((m) => [m[1], m[2]])), BIZ_COLOURS);
});
