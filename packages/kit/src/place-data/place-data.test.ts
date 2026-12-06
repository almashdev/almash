import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { blockIds, makeCtx, placeBoard, sunTimes, ontarioOffset, hhmm } from './index.ts';

const dir = mkdtempSync(path.join(tmpdir(), 'pd-'));
writeFileSync(path.join(dir, 'census.json'), JSON.stringify({ id: 'census', source: { name: 'Test census', url: 'https://example.test/c' }, rows: { 'city-a': { population: 12345, growth: 4.2, ownerShare: 61.5, dwellingShare: { Detached: 70, Apartment: 30 } } } }));
const place = { slug: 'hood-1', name: 'Hood One', lat: 43.65, lng: -79.38, kind: 'neighbourhood', parent: 'city-a' };

describe('place data layer', () => {
  it('shows only blocks with data, labels a parent figure, and cites every source', () => {
    const b = placeBoard(makeCtx(place, [], dir), blockIds());
    const ids = b.sections.map((s) => s.id);
    expect(ids).toContain('people'); expect(ids).toContain('dwellings'); expect(ids).toContain('daylight');
    expect(ids).not.toContain('climate'); expect(ids).not.toContain('income');
    expect(b.sections.find((s) => s.id === 'people')!.paras[0]).toContain('wider area');
    expect(b.sources.map((s) => s.name)).toContain('Test census');
  });
  it('hides every data block when no dataset exists', () => {
    const b = placeBoard(makeCtx({ ...place, parent: null }, [], dir), blockIds());
    expect(b.sections.map((s) => s.id)).toEqual(['daylight']);
  });
  it('rejects an unknown block id', () => { expect(() => placeBoard(makeCtx(place, [], dir), ['nope'])).toThrow(); });
  it('daylight for Toronto is plausible: June day about 15 h, December about 9 h', () => {
    const j = new Date(Date.UTC(2026, 5, 21)); const d = new Date(Date.UTC(2026, 11, 21));
    const a = sunTimes(43.65, -79.38, j, ontarioOffset(j))!; const z = sunTimes(43.65, -79.38, d, ontarioOffset(d))!;
    expect((a.set - a.rise) / 60).toBeGreaterThan(15); expect((a.set - a.rise) / 60).toBeLessThan(15.5);
    expect((z.set - z.rise) / 60).toBeGreaterThan(8.7); expect((z.set - z.rise) / 60).toBeLessThan(9.3);
    expect(hhmm(a.rise)).toMatch(/^5:\d\d$/);
  });
});
