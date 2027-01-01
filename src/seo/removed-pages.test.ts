import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retiredPath, retiredPlaces, worldParentOf, ancestorPaths, checkRedirects, nearestLive, removedAnswer, removedResponse, swapSegment } from './removed-pages.ts';
import type { WorldPlace } from '../world-places/index.ts';

const parent: Record<string, string> = { 'ca-on-hood': 'ca-on-toronto', 'ca-on-toronto': 'ca-on', 'ca-on': 'ca', 'fr-paris': 'fr' };
const parentOf = (s: string) => parent[s] ?? null;

test('removed pages: a cut place goes to its nearest live parent', () => {
  const live = new Set(['ca-on', 'ca', 'fr']);
  assert.equal(nearestLive('ca-on-hood', parentOf, (s) => live.has(s)), 'ca-on');
  assert.equal(nearestLive('fr-paris', parentOf, (s) => live.has(s)), 'fr');
});

test('removed pages: the country is the last resort, and nothing live gives null', () => {
  assert.equal(nearestLive('xx-town', () => null, (s) => s === 'xx', () => 'xx'), 'xx');
  assert.equal(nearestLive('xx-town', () => null, () => false, () => 'xx'), null);
});

test('removed pages: a parent loop ends', () => {
  assert.equal(nearestLive('a', (s) => (s === 'a' ? 'b' : 'a'), () => false), null);
});

test('removed pages: paths', () => {
  assert.deepEqual(ancestorPaths('/rent/camera/old'), ['/rent/camera', '/rent', '/']);
  assert.equal(swapSegment('/rent/camera/in/old?x=1', 'old', 'new'), '/rent/camera/in/new');
});

test('removed pages: first live candidate is the 301, none is a 410, never itself', () => {
  const live = new Set(['/rent', '/']);
  assert.deepEqual(removedAnswer('/rent/x', ['/rent/x', '/rent/y', '/rent'], (p) => live.has(p)), { status: 301, to: '/rent' });
  assert.deepEqual(removedAnswer('/x', ['/nope'], () => false), { status: 410 });
});

test('removed pages: the response is a permanent 301 with an absolute location, or a 410', () => {
  const r = removedResponse({ status: 301, to: '/rent' }, 'https://example.ca');
  assert.equal(r.status, 301);
  assert.equal(r.headers.get('location'), 'https://example.ca/rent');
  assert.equal(removedResponse({ status: 410 }, 'https://example.ca').status, 410);
});

test('removed pages: checkRedirects finds chains, dead targets, self loops and sitemap leaks', () => {
  const live = (p: string) => ['/a', '/b'].includes(p);
  assert.deepEqual(checkRedirects({ '/x': '/a', '/y': '/b' }, live), []);
  assert.match(checkRedirects({ '/x': '/y', '/y': '/a' }, live)[0]!, /chain/);
  assert.match(checkRedirects({ '/x': '/gone' }, live)[0]!, /not a live page/);
  assert.match(checkRedirects({ '/x': '/x' }, live)[0]!, /itself/);
  assert.match(checkRedirects({ '/x': '/a' }, live, ['/x'])[0]!, /sitemap/);
});

test('removed pages: world parents run neighbourhood, region, country', () => {
  const row = (slug: string, feature: 'country' | 'region' | 'city' | 'neighbourhood', admin1: string) => ({ slug, country: 'CA', admin1, feature, name: slug, lat: null, lng: null, population: null, geonameId: 1 });
  const p = worldParentOf([row('canada', 'country', ''), row('canada-ontario', 'region', '08'), row('canada-ontario-toronto', 'city', '08'), row('canada-ontario-toronto-x', 'neighbourhood', '08')]);
  assert.equal(p('canada-ontario-toronto-x'), 'canada-ontario');
  assert.equal(p('canada-ontario'), 'canada');
  assert.equal(p('canada'), null);
  assert.equal(p('nowhere'), null);
});

test('removed pages: a retired place goes to its nearest served place, a served or unknown one stays', () => {
  const row = (slug: string, feature: 'country' | 'region' | 'city' | 'neighbourhood', cc: string, admin1: string) => ({ slug, country: cc, admin1, feature, name: slug, lat: null, lng: null, population: null, geonameId: 1 });
  const rows = [row('canada', 'country', 'CA', ''), row('canada-ontario', 'region', 'CA', '08'), row('canada-ontario-toronto', 'city', 'CA', '08'), row('france', 'country', 'FR', ''), row('france-paris', 'city', 'FR', '')];
  const served = (p: { feature: string; country: string }) => p.feature === 'region' || p.feature === 'country' || (p.country === 'CA' && p.feature === 'city');
  const to = retiredPlaces(rows, served);
  assert.equal(to('france-paris'), 'france');
  assert.equal(to('canada-ontario-toronto'), null);
  assert.equal(to('nowhere'), null);
});

test('removed pages: retiredPath swaps the retired segment anywhere in the path', () => {
  const r = (s: string) => (s === 'old' ? 'new' : null);
  assert.equal(retiredPath('/rent-a/drill/in/old?x=1', r), '/rent-a/drill/in/new');
  assert.equal(retiredPath('/rent-a/drill', r), null);
});

test('removed pages: a retired place with no served ancestor goes to the fallback', () => {
  const rows = [{ slug: 'canada', country: 'CA', admin1: '', feature: 'country' as const, name: 'c', lat: null, lng: null, population: null, geonameId: 1 }, { slug: 'france', country: 'FR', admin1: '', feature: 'country' as const, name: 'f', lat: null, lng: null, population: null, geonameId: 2 }, { slug: 'france-paris', country: 'FR', admin1: '', feature: 'city' as const, name: 'p', lat: null, lng: null, population: null, geonameId: 3 }];
  const served = (p: { country: string }) => p.country === 'CA';
  assert.equal(retiredPlaces(rows, served)('france-paris'), null);
  assert.equal(retiredPlaces(rows, served, 'canada')('france-paris'), 'canada');
});

test('the answers of the whole place list hold none of its rows (REQ-074: two sites ran out of memory)', async () => {
  const { loadWorldPlaces } = await import('../world-places/index.ts');
  let rows: WorldPlace[] | null = loadWorldPlaces().all();
  const gone = new WeakRef(rows[1000]!), to = retiredPlaces(rows, (p) => p.feature !== 'neighbourhood' && p.feature !== 'city');
  rows = null;
  const { setFlagsFromString } = await import('node:v8'), { runInNewContext } = await import('node:vm');
  setFlagsFromString('--expose-gc');
  await new Promise((r) => setTimeout(r, 0)); (runInNewContext('gc') as () => void)();
  assert.equal(gone.deref(), undefined);
  assert.equal(to('canada'), null);
});
