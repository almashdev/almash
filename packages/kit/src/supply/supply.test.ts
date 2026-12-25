import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { cleanItem, readFeed, type SupplyItem } from './feed.ts';
import { guardedFetch, publicAddress } from './guarded-fetch.ts';
import { dedupe, ownSite, pickLocal, regionOf } from './kinds.ts';
import { inBox, looksWhole, ONTARIO_BOX, type OverturePlace } from './overture.ts';
import { asksNoMail, lowestPrice, offersIn, pageText, publishedEmail, readSite, robotsAllows } from './site-read.ts';

const place = (name: string, cat: string, x: Partial<OverturePlace> = {}): OverturePlace => ({ id: name, confidence: 0.9, operating_status: 'open', names: { primary: name }, taxonomy: { primary: cat },
  websites: ['http://www.pine-lake.example.test/'], phones: ['+15555550101'], emails: null, addresses: [{ freeform: '1 Lake Rd', locality: 'Huntsville', region: 'CA-ON', postcode: 'P1H 1A1', country: 'CA' }], lat: 45.3, lng: -79.2, ...x });
const kinds = (name: string, cat: string, x: Partial<OverturePlace> = {}) => { const r = pickLocal(place(name, cat, x)); return r ? `${r.kinds.join('+')}:${r.style}:${r.listed ? 'listed' : 'held'}` : null; };

test('small stays, boats, jet skis and chauffeurs are picked', () => {
  assert.equal(kinds('Pine Lake Motel', 'motel'), 'stay:motel:listed');
  assert.equal(kinds('Hotel Spa Le Lac', 'hotel'), 'stay:hotel:listed');
  assert.equal(kinds('Muskoka Pontoon Rentals', 'boat_rental_and_training'), 'boat:boat_rental:listed');
  assert.equal(kinds('Wave Jet Ski and Boat Rentals', 'jet_skis_rental'), 'boat+jet_ski:jet_ski_rental:listed');
  for (const n of ['Dog Lake Resort', 'Hampton Cottages', 'Church Street Inn']) assert.match(kinds(n, 'resort')!, /listed/, n);
  assert.equal(kinds('North Limousine Service', 'limo_service'), 'chauffeur:limousine:listed');
});
test('chains, towers, drafting offices and car rental firms are not', () => {
  for (const [n, c] of [['Super 8 by Wyndham', 'motel'], ['Best Western Plus Lakeside', 'hotel'], ['Lakeview Apartments', 'lodging'], ['Elks Lodge #58', 'lodge'], ['Kipp Design & Drafting', 'canoe_and_kayak_hire_service'],
    ['Airport Car Rental', 'airport_shuttle'], ['City Car Rentals', 'car_rental_service'], ['Royal Oak Pub', 'lodging'], ['Homes for Rent Inc', 'holiday_rental_home']] as const) assert.equal(kinds(n, c), null, n);
  assert.equal(kinds('Pine Inn', 'inn', { websites: ['https://www.marriott.com/x'] }), null, 'a chain by its website');
  assert.equal(kinds('Pine Inn', 'inn', { operating_status: 'permanently_closed' }), null);
  assert.equal(kinds('Pine Inn', 'inn', { addresses: [{ region: 'NY', country: 'US' }] }), null);
});
test('a stay with no website of its own is listed only when its name says that it is one', () => {
  assert.match(kinds('Club des Pistes', 'hotel', { websites: [] })!, /held/);
  assert.match(kinds('Pine Lake Motel', 'motel', { websites: [] })!, /listed/);
  assert.match(kinds('Ryan Mansion', 'hotel')!, /listed/);
  for (const n of ['Dufferin Concrete', 'Centre de Ski Mont Blanc', 'Resort Owners Group']) assert.doesNotMatch(kinds(n, 'hotel') ?? '', /listed/, n);
  assert.equal(ownSite(['https://abnb.me/abc']), null);
});
test('small stays only: groups, big resorts and city hotels are held, and so is a name that is only an address', () => {
  const at = (locality: string) => ({ addresses: [{ freeform: '1 Main St', locality, region: 'CA-ON', postcode: 'M5V 1A1', country: 'CA' }] });
  for (const [n, c, t] of [['Bisha Hotel', 'hotel', 'Toronto'], ['Ace Hotel Toronto', 'hotel', 'toronto'], ['Hôtel Bonaventure', 'hotel', 'Montréal'], ['Parc Suites Hotel', 'resort', 'Ottawa'], ['Deerhurst Resort', 'resort', 'Huntsville'], ['Grand Times Hotel', 'hotel', 'Huntsville'],
    ['105 West Lodge Ave', 'lodging', 'Toronto'], ['48 King West', 'lodging', 'Huntsville'], ['640 Dixon Road', 'hotel', 'Huntsville'], ['West Lodge Avenue', 'lodge', 'Huntsville']] as const) assert.match(kinds(n, c, at(t))!, /held/, n);
  for (const [n, c, t] of [['The Annex Boutique Hotel', 'hotel', 'Toronto'], ['Ambassador Inn', 'hotel', 'Toronto'], ['Ladder House', 'hostel', 'Toronto'], ['Regent Hotel', 'hotel', 'Huntsville'], ['40 Bay Street Bed & Breakfast', 'bed_and_breakfast', 'Toronto'],
    ['401 Motel', 'motel', 'Huntsville'], ['Inn at Bay Street', 'inn', 'Huntsville']] as const) assert.match(kinds(n, c, at(t))!, /listed/, n);
  assert.deepEqual(['toronto', 'NORTH BAY', 'la Malbaie', 'Port Hope'].map((t) => pickLocal(place('Pine Inn', 'inn', at(t)))!.town), ['Toronto', 'North Bay', 'La Malbaie', 'Port Hope']);
});
test('a doubtful place is held, not listed', () => {
  assert.equal(kinds('Pine Inn', 'inn', { confidence: 0.4 }), 'stay:inn:held');
  assert.equal(kinds('Alex Sample', 'holiday_rental_home'), 'stay:vacation_rental:held');
  assert.equal(kinds('Pine Inn', 'inn', { phones: null, websites: ['https://airbnb.com/h/x'] }), 'stay:inn:held');
});
test('a booking site or a social page is not the business\'s own site', () => {
  assert.equal(ownSite(['https://www.airbnb.ca/rooms/1', 'https://m.facebook.com/x', 'pine-inn.example.test/about?x=1']), 'http://pine-inn.example.test/');
  assert.equal(ownSite(['http://10.0.0.1/', 'http://localhost/', 'https://site.example.test:8443/']), null);
});
test('region codes and one row a business', () => {
  assert.deepEqual([regionOf('CA-ON', null), regionOf('Québec', null), regionOf(null, 'V0V 1A0'), regionOf('Texas', null)], ['ON', 'QC', 'BC', null]);
  const a = pickLocal(place('Pine Lake Motel', 'motel'))!, b = { ...a, id: 'b', name: 'Pine Lake Motel & Cabins', confidence: 0.7 }, far = { ...a, confidence: 0.8, id: 'c', phone: '+15555550102', town: 'Bancroft', name: 'Other Motel' };
  assert.deepEqual(dedupe([b, a, far]).map((x) => x.id), ['Pine Lake Motel', 'c']);
  assert.ok(inBox(ONTARIO_BOX, 45, -79) && !inBox(ONTARIO_BOX, 49, -123) && looksWhole(300, 350) && !looksWhole(200, 350));
});

test('robots.txt', () => {
  const r = 'User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.pdf$\n\nUser-agent: OtherBot\nUser-agent: LocalListingsReader\nDisallow: /';
  assert.equal(robotsAllows(r, 'LocalListingsReader/1.0', '/'), false);
  assert.deepEqual(['/', '/private/x', '/private/open/a', '/a.pdf', '/a.pdf.html'].map((p) => robotsAllows(r, 'someone/1', p)), [true, false, true, false, true]);
  assert.equal(robotsAllows('', 'x', '/'), true);
});
test('only an address that the business publishes for itself is taken', () => {
  const at = (h: string) => publishedEmail(h, h.replace(/<[^>]+>/g, ' '), 'www.pine.example');
  assert.equal(at('<a href="mailto:Info@pine.example?subject=x">mail</a> webdesign@agency.test'), 'info@pine.example');
  assert.equal(at('write to pinelake@gmail.com'), 'pinelake@gmail.com');
  assert.equal(at('site by hello@agency.test, noreply@pine.example, privacy@pine.example, logo@2x.png'), null);
});
test('an address in a comment, a designer\'s credit or half an accented address is not taken', () => {
  const at = (h: string) => publishedEmail(h, pageText(h), 'pine.example');
  for (const h of ['<!-- mailto:dev.guy@gmail.com --> hi', '<p>Website by janedesigns@gmail.com</p>', 'Design: <a href="mailto:jane@gmail.com">Jane</a>', 'Photos by <b>pix@gmail.com</b>', 'courriel: réservation@pine.example']) assert.equal(at(h), null, h);
  assert.equal(at('<p>Courriel : chezpine@videotron.ca</p>'), 'chezpine@videotron.ca');
});
test('a hostile page is read in a moment', () => {
  const t = Date.now();
  for (const unit of ['<!--', '<svg ', '<script></script ', '<script ', '<', '<a href="x" ', '$1 ', 'a@', 'no unsolicited ', '&#', 'do not ']) { const h = unit.repeat(Math.ceil(1_500_000 / unit.length)); const x = pageText(h); offersIn(x, 'stay'); lowestPrice(x, 'stay'); asksNoMail(x); publishedEmail(h, x, 'pine.example'); }
  robotsAllows(`disallow: a${' '.repeat(90_000)}b`, 'x', '/');
  assert.ok(Date.now() - t < 20_000, `${Date.now() - t} ms`);
});
test('a request not to be written to is seen, in English and French', () => {
  for (const s of ['Please, no unsolicited emails.', 'We do not accept unsolicited commercial messages', 'Do not send us marketing emails', 'Aucune sollicitation', 'No soliciting']) assert.ok(asksNoMail(s), s);
  assert.ok(!asksNoMail('Email us to book your stay. We do not accept pets.'));
});
test('prices and offers', () => {
  assert.deepEqual(lowestPrice('Rooms from $129.00 / night. Pet fee $25 per night. Extra guest $60 per night', 'stay'), { cents: 12900, unit: 'night' });
  assert.deepEqual(lowestPrice('à partir de 145 $ par nuit', 'stay'), { cents: 14500, unit: 'night' });
  assert.deepEqual(lowestPrice('Pontoon $1,200 per day', 'boat'), { cents: 120000, unit: 'day' });
  assert.equal(lowestPrice('Call us at 555 0101. Open 24 hours. $5 a night firewood', 'stay'), null);
  assert.deepEqual(offersIn('Free WiFi, heated pool, pets welcome', 'stay'), ['wifi', 'pool', 'pets']);
  assert.deepEqual(offersIn('Sea-Doo and pontoon hire', 'jet_ski'), ['pontoon', 'jet_ski']);
});
test('a site is read: front page, contact page and price page, inside its robots.txt', async () => {
  const web: Record<string, string> = { '/robots.txt': 'User-agent: *\nDisallow: /admin', '/': '<a href="/contact-us">Contact</a> <a href="/admin/rates">Rates</a> <a href="/rates">Our rates</a> Motel by the lake with free wifi',
    '/contact-us': 'Write to <b>info@pine.example</b>', '/rates': 'Rooms from $99 per night' };
  const asked: string[] = [];
  const fetchPage = async (u: string) => { const x = new URL(u); asked.push(x.pathname); const body = web[x.pathname]; return { url: u, status: body === undefined ? 404 : 200, type: 'text/html', body: body ?? '' }; };
  const r = await readSite('https://pine.example/', 'stay', { fetchPage, pauseMs: 0 });
  assert.deepEqual(r, { state: 'ok', email: 'info@pine.example', emailUrl: 'https://pine.example/contact-us', noSolicit: false, offers: ['wifi'], price: { cents: 9900, unit: 'night', url: 'https://pine.example/rates' }, pages: 3 });
  assert.deepEqual(asked, ['/robots.txt', '/', '/contact-us', '/rates']);
  web['/robots.txt'] = 'User-agent: *\nDisallow: /';
  const state = async (f: typeof fetchPage) => (await readSite('https://pine.example/', 'stay', { fetchPage: f, pauseMs: 0 })).state;
  assert.equal(await state(fetchPage), 'robots');
  web['/robots.txt'] = '';
  assert.equal(await state(async (u) => ({ ...(await fetchPage(u)), url: u.endsWith('robots.txt') ? u : 'https://bigbooking.example/pine' })), 'moved');
  assert.equal(await state(async (u) => { if (u.endsWith('robots.txt')) throw new Error('down'); return fetchPage(u); }), 'down', 'no robots.txt answer: not read');
});
test('a page inside our own network is never read', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.30.7.2', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '2002:a00:1::']) assert.equal(publicAddress(ip), false, ip);
  assert.ok(publicAddress('93.184.216.34') && publicAddress('2606:4700::1111'));
  for (const u of ['http://127.0.0.1/', 'http://[::1]/', 'http://localhost/', 'http://intranet/', 'https://a.example.test:5432/', 'ftp://a.example.test/', 'https://u:p@a.example.test/']) await assert.rejects(guardedFetch(u, { userAgent: 'x' }), /refused/, u);
});
test('a page over the size limit is cut, a slow one is dropped, redirects are followed', async () => {
  const srv = createServer((q, r) => { if (q.url === '/go') { r.writeHead(302, { location: '/big' }); r.end(); } else if (q.url === '/big') { r.setHeader('content-type', 'text/html'); r.end('a'.repeat(50_000)); } else if (q.url === '/drip') { const s = r.socket!; s.write('HTTP/1.1 200 OK\r\n'); const i = setInterval(() => s.write('x'), 50); s.on('close', () => clearInterval(i)); } else if (q.url === '/loop') { r.writeHead(302, { location: '/loop' }); r.end(); } });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`, o = { userAgent: 'x', allowPrivate: true, timeoutMs: 300, maxBytes: 1000 };
  try {
    const p = await guardedFetch(`${base}/go`, o); assert.deepEqual([p.status, p.body.length, new URL(p.url).pathname], [200, 1000, '/big']);
    await assert.rejects(guardedFetch(`${base}/slow`, o), /too slow/); await assert.rejects(guardedFetch(`${base}/drip`, o), /too slow/);
    await assert.rejects(guardedFetch(`${base}/go`, { ...o, allow: async (u) => u.pathname !== '/big' }), /robots/); await assert.rejects(guardedFetch(`${base}/loop`, o), /redirects/);
  } finally { srv.closeAllConnections(); srv.close(); }
});

const item: SupplyItem = { id: 'a1', kind: 'boat', title: 'Pontoon', business: 'Pine Boats', town: 'Huntsville', region: 'ON', country: 'CA', lat: 45.33, lng: -79.22, price_cents: 25000, price_unit: 'hour', photos: ['https://boook.ca/files/a.webp'], url: 'https://boook.ca/find/b/pine', home: 'boook', claimed: true, updated_at: '2026-12-24T00:00:00Z' };
test('the feed keeps only well-formed items of its own home', () => {
  assert.deepEqual(cleanItem(item, 'boook'), item);
  for (const bad of [{ url: 'https://evil.example.test/' }, { url: 'javascript:alert(1)' }, { home: 'ajar' }, { kind: 'car' }, { title: '<b>x</b>' }, { updated_at: 'soon' }]) assert.equal(cleanItem({ ...item, ...bad }, 'boook'), null, JSON.stringify(bad));
  assert.deepEqual(cleanItem({ ...item, photos: ['https://evil.example.test/a.jpg'], price_cents: -5 }, 'boook'), { ...item, photos: [], price_cents: null, price_unit: null });
});
test('a whole feed is read page by page; a failed page fails the read', async () => {
  const answer = (pages: Record<string, unknown>) => (async (u: string) => { const c = new URL(u).searchParams.get('cursor') ?? ''; return { ok: c in pages, status: c in pages ? 200 : 500, json: async () => pages[c] }; }) as unknown as typeof fetch;
  const two = await readFeed('boook', { fetcher: answer({ '': { v: 1, items: [item], next: 'a1' }, a1: { v: 1, items: [{ ...item, id: 'b2' }], next: null } }) });
  assert.deepEqual(two.map((x) => x.id), ['a1', 'b2']);
  await assert.rejects(readFeed('boook', { fetcher: answer({ '': { v: 1, items: [item], next: 'gone' } }) }), /answered 500/);
  await assert.rejects(readFeed('boook', { fetcher: answer({ '': { v: 1, items: [], next: 'a' }, a: { v: 1, items: [], next: 'a' } }) }), /repeats/);
});

test('the web half never reaches the parquet reader, not even through a type', () => {
  const seen = new Set<string>(), walk = (f: string) => { if (seen.has(f)) return; seen.add(f); for (const m of readFileSync(new URL(f, import.meta.url), 'utf8').matchAll(/from '(\.\/[^']+)'/g)) walk(m[1]!); };
  walk('./index.ts');
  assert.deepEqual([...seen].sort(), ['./feed.ts', './index.ts', './kinds.ts']);
});
