import assert from 'node:assert/strict';
import { test } from 'node:test';
import { directionsTo, mapsLink } from './directions.ts';

test('a directions link opens the maps of the phone', () => {
  const to = directionsTo('1 Example St, Toronto');
  assert.equal(mapsLink(to, 'ios'), 'https://maps.apple.com/?daddr=1%20Example%20St%2C%20Toronto');
  assert.equal(mapsLink(to, 'android'), to);
  assert.equal(mapsLink(directionsTo({ lat: 43.6, lng: -79.4 }), 'ios'), 'https://maps.apple.com/?daddr=43.6%2C-79.4');
  assert.equal(mapsLink('https://brand.example.test/maps/dir/?destination=x', 'ios'), null);
  assert.equal(mapsLink('/listings', 'ios'), null);
});
