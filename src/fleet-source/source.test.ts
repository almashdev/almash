import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchFleet } from './source.ts';

const car = { id: 'CC-1', name: '2023 Kia Seltos', make: 'Kia', model: 'Seltos', year: 2023, class: 'suv', seats: 5, transmission: 'automatic', fuel: 'gas', area: 'Toronto', daily_cad: 65, weekly_cad: null, monthly_cad: null, km_per_day: 200, photo: null, photo_alt: null, url: 'https://carmacars.ca/cars/a?ref=boook', book_url: 'https://carmacars.ca/cars/a?ref=boook' };
const reply = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

test('good cars pass, a car with a foreign book link is dropped', async () => {
  const out = await fetchFleet('boook', { fetcher: reply({ v: 1, cars: [car, { ...car, id: 'x', book_url: 'https://evil.example/cars/a' }, { ...car, daily_cad: 0 }] }) });
  assert.deepEqual(out.map((c) => c.id), ['CC-1']);
});
test('a failed or wrong-version read gives an empty list', async () => {
  assert.deepEqual(await fetchFleet('ajar', { fetcher: reply({}, false) }), []);
  assert.deepEqual(await fetchFleet('ajar', { fetcher: reply({ v: 2, cars: [car] }) }), []);
  assert.deepEqual(await fetchFleet('ajar', { fetcher: (async () => { throw new Error('down'); }) as unknown as typeof fetch }), []);
});
