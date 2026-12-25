import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapRegion } from './marketing.ts';

test('map region clamps the width and widens longitude away from the equator', () => {
  assert.equal(mapRegion({ lat: 0, lng: 0 }, 1).latitudeDelta, 2 / 111);
  assert.equal(mapRegion({ lat: 0, lng: 0 }, 99999).latitudeDelta, 4000 / 111);
  assert.ok(mapRegion({ lat: 60, lng: 0 }, 100).longitudeDelta > mapRegion({ lat: 0, lng: 0 }, 100).longitudeDelta);
});
