import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blockIds, makeCtx, placeBoard, sunTimes, ontarioOffset, hhmm } from './index.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'pd-'));
writeFileSync(path.join(dir, 'census.json'), JSON.stringify({ id: 'census', source: { name: 'Test census', url: 'https://example.test/c' }, rows: { 'city-a': { population: 12345, growth: 4.2, ownerShare: 61.5, dwellingShare: { Detached: 70, Apartment: 30 } } } }));
const place = { slug: 'hood-1', name: 'Hood One', lat: 43.65, lng: -79.38, kind: 'neighbourhood', parent: 'city-a' };

test('shows only blocks with data, labels a parent figure, and cites every source', () => {
    const b = placeBoard(makeCtx(place, [], dir), blockIds());
    const ids = b.sections.map((s) => s.id);
    for (const x of ['people', 'dwellings', 'daylight']) assert.ok(ids.includes(x));
    assert.ok(!ids.includes('climate') && !ids.includes('income'));
    assert.match(b.sections.find((s) => s.id === 'people')!.paras[0]!, /wider area/);
    assert.ok(b.sources.map((s) => s.name).includes('Test census'));
  });
test('hides every data block when no dataset exists', () => {
    const b = placeBoard(makeCtx({ ...place, parent: null }, [], dir), blockIds());
    assert.deepEqual(b.sections.map((s) => s.id), ['daylight']);
  });
test('rejects an unknown block id', () => { assert.throws(() => placeBoard(makeCtx(place, [], dir), ['nope'])); });
test('daylight for Toronto is plausible: June day about 15 h, December about 9 h', () => {
    const j = new Date(Date.UTC(2026, 5, 21)); const d = new Date(Date.UTC(2026, 11, 21));
    const a = sunTimes(43.65, -79.38, j, ontarioOffset(j))!; const z = sunTimes(43.65, -79.38, d, ontarioOffset(d))!;
    assert.ok((a.set - a.rise) / 60 > 15 && (a.set - a.rise) / 60 < 15.5);
    assert.ok((z.set - z.rise) / 60 > 8.7 && (z.set - z.rise) / 60 < 9.3);
    assert.match(hhmm(a.rise), /^5:\d\d$/);
  });
test('sunrise and sunset show only where the clock is Toronto\'s; elsewhere the length of the day', () => {
  const head = (slug: string, lat: number, lng: number) => { const t = placeBoard(makeCtx({ slug, name: 'X', lat, lng, kind: 'city', parent: null }, [], dir), ['daylight']).sections[0]!.table!; return { head: t.head, jan: t.rows[0]! }; };
  const to = head('canada-ontario-toronto', 43.65, -79.38); assert.deepEqual(to.head, ['Month', 'Sunrise', 'Sunset', 'Daylight']); assert.match(String(to.jan[1]), /^7:4\d$/);
  for (const [slug, lat, lng] of [['canada-british-columbia-vancouver', 49.28, -123.12], ['canada-ontario-kenora', 49.77, -94.49], ['canada-nova-scotia-halifax', 44.65, -63.57]] as const) assert.deepEqual(head(slug, lat, lng).head, ['Month', 'Daylight'], slug);
});
test('Ontario holidays follow their rules', async () => {
  const { ontarioHolidays, easter } = await import('./holidays.ts');
  const h = (y: number) => Object.fromEntries(ontarioHolidays(y).map((x) => [x.name, `${x.month + 1}-${x.day}`]));
  assert.equal(easter(2026).toISOString().slice(0, 10), '2026-04-05');
  assert.deepEqual([h(2026)['Good Friday'], h(2026)['Family Day'], h(2026)['Victoria Day'], h(2026)['Labour Day'], h(2026)['Thanksgiving']], ['4-3', '2-16', '5-18', '9-7', '10-12']);
  assert.equal(h(2027)['Victoria Day'], '5-24');
  const ids = placeBoard(makeCtx({ ...place, slug: 'canada-ontario-toronto' }, [], dir), ['holidays']).sections.map((s) => s.id);
  assert.deepEqual(ids, ['holidays']);
  assert.deepEqual(placeBoard(makeCtx({ ...place, slug: 'canada-alberta-x' }, [], dir), ['holidays']).sections, []);
});

test('bylaws link comes from the dataset, with the parent city for a neighbourhood; observances only in Canada', () => {
  const real = makeCtx({ ...place, slug: 'canada-ontario-toronto-x', parent: 'canada-ontario-toronto' });
  const b = placeBoard(real, ['bylaws', 'observances']);
  assert.deepEqual(b.sections.map((s) => s.id), ['bylaws', 'observances']);
  assert.match(b.sections[0]!.links![0]!.href, /^https:\/\/www\.toronto\.ca\//);
  const none = placeBoard(makeCtx({ ...place, slug: 'australia-x', parent: null }), ['bylaws', 'observances']);
  assert.deepEqual(none.sections, []);
});
