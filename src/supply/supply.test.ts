import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { factLines } from './fact-words.ts';
import { cleanItem, readFeed, type SupplyItem } from './feed.ts';
import { guardedFetch, publicAddress } from './guarded-fetch.ts';
import { dedupe, ownSite, pickLocal, plainSite, readMark, regionOf } from './kinds.ts';
import { inBox, looksWhole, ONTARIO_BOX, type OverturePlace } from './overture.ts';
import { csvRows, registryRows } from './registry-qc.ts';
import { cleanFacts, confirms, factsIn, structured } from './site-facts.ts';
import { asksNoMail, dayPrice, lowestPrice, MAIL_PROVIDERS, mailboxes, offersIn, pageText, publishedEmail, readSite, robotsAllows, tablePrice } from './site-read.ts';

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
  assert.equal(ownSite(['https://www.airbnb.ca/rooms/1', 'https://m.facebook.com/x', 'pine-inn.example.test/about?x=1']), 'http://pine-inn.example.test/about?x=1');
  // a page inside somebody else's site is never shortened to that whole site
  const deep = `https://portal.example.test/${'a'.repeat(90)}`;
  assert.equal(ownSite(['https://portal.example.test/?shop=5']), 'https://portal.example.test/?shop=5');
  assert.equal(ownSite([deep]), deep);
  assert.equal(ownSite([`${deep}?q=${'b'.repeat(300)}`]), 'https://portal.example.test/?', 'too long to keep: marked as not the whole site');
  assert.equal(ownSite(['https://portal.example.test/#/shop/5']), 'https://portal.example.test/#/shop/5');
  assert.equal(ownSite(['https://pine.example.test/?utm_source=maps&gclid=1']), 'https://pine.example.test/');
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
  assert.deepEqual(r, { state: 'ok', email: 'info@pine.example', emailUrl: 'https://pine.example/contact-us', emailSure: false, noSolicit: false, offers: ['wifi'], price: { cents: 9900, unit: 'night', url: 'https://pine.example/rates' }, pages: 3, confirms: false, facts: {}, photos: [], photosUrl: null });
  assert.deepEqual(asked, ['/robots.txt', '/', '/contact-us', '/rates']);
  web['/robots.txt'] = 'User-agent: *\nDisallow: /';
  const state = async (f: typeof fetchPage) => (await readSite('https://pine.example/', 'stay', { fetchPage: f, pauseMs: 0 })).state;
  assert.equal(await state(fetchPage), 'robots');
  web['/robots.txt'] = '';
  assert.equal(await state(async (u) => ({ ...(await fetchPage(u)), url: u.endsWith('robots.txt') ? u : 'https://bigbooking.example/pine' })), 'moved');
  assert.equal(await state(async (u) => { if (u.endsWith('robots.txt')) throw new Error('down'); return fetchPage(u); }), 'down', 'no robots.txt answer: not read');
});
// a site whose photo host answers as told: what our page would get, and what its own page gets
const JPEG = (w: number, h: number) => { const b = new Uint8Array(600); b.set([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255]); return b; };
const photoSite = (html: string, more: Record<string, string> = {}, o: { block?: boolean; robots?: string } = {}) => readSite('https://pine.example/', 'stay', { site: 'https://boook.ca', pauseMs: 0,
  fetchPage: async (u) => { const p = new URL(u).pathname, body = ({ '/robots.txt': '', '/': html, ...more } as Record<string, string>)[p]; return { url: u, status: body === undefined ? 404 : 200, type: 'text/html', body: body ?? '' }; },
  fetchBytes: async (u, f) => { const x = new URL(u), r = { url: u, status: 200, type: 'image/jpeg', length: 90_000, robots: '', corp: '', body: JPEG(1200, 800) };
    if (x.pathname === '/robots.txt') return { ...r, type: 'text/plain', body: new TextEncoder().encode(o.robots ?? '') };
    if (x.pathname.includes('missing')) return { ...r, status: 404 }; if (x.pathname.includes('tiny')) return { ...r, body: JPEG(90, 60) };
    assert.ok(f.referer); return o.block && f.referer === 'https://boook.ca/' ? { ...r, status: 403 } : r; } });
test('the photos of a business are the ones on its own pages, checked as our page loads them', async () => {
  const html = '<meta property="og:image" content="/front.jpg"><img src="/logo.png"><img src="/room-300x200.jpg" srcset="/room-300x200.jpg 300w, /room-1200x800.jpg 1200w"><img src="/missing.jpg"><img src="/tiny.jpg"><img src="/x.jpg" alt="Our staff"><img src="https://a0.muscache.com/y.jpg"><img src="/shutterstock_123.jpg"><a href="/gallery">Photos</a><a href="/about">About</a> Our rooms';
  const more = { '/gallery': '<img src="/room-1200x800.jpg"><img src="/lake.jpg">', '/about': '<img src="/us.jpg">' }, r = await photoSite(html, more);
  assert.deepEqual([r.photos.map((p) => new URL(p).pathname), r.photosUrl], [['/front.jpg', '/room-1200x800.jpg', '/lake.jpg'], 'https://pine.example/']);
  const none = async (h: string, m = more as Record<string, string>, o = {}) => { const x = await photoSite(h, m, o); assert.deepEqual([x.photos, x.photosUrl], [[], null]); return x.photosWhy; };
  assert.equal(await none(html, more, { block: true }), 'refused', 'its host does not serve our page');
  assert.equal(await none(html, more, { robots: 'User-agent: *\nDisallow: /' }), 'refused');
  assert.equal(await none(`<meta name="robots" content="noimageindex">${html}`, {}), 'tag');
  assert.equal(await none(`${html}<a href="/terms">Terms</a>`, { ...more, '/terms': 'No part of this website may be reproduced without written permission.' }), 'terms');
});
test('on a website that several businesses share, only its own page counts', async () => {
  const web: Record<string, string> = { '/robots.txt': '', '/': 'Chalets from $509 per night', '/pine': '<head><meta property="og:image" content="/pine.jpg"></head><body><img src="/oak.jpg"><a href="/rates">Rates</a> Three bedrooms, book now. info@portal.example. Other chalets from $200 per night</body>', '/rates': 'From $509 per night' };
  const get = (u: string) => readSite(u, 'stay', { shared: true, site: 'https://boook.ca', pauseMs: 0, fetchPage: async (x) => { const b = web[new URL(x).pathname]; return { url: x, status: b === undefined ? 404 : 200, type: 'text/html', body: b ?? '' }; }, fetchBytes: async (u) => (u.endsWith('robots.txt') ? { url: u, status: 404, type: '', length: 0, robots: '', corp: '', body: new Uint8Array() } : { url: u, status: 200, type: 'image/jpeg', length: 90_000, robots: '', corp: '', body: JPEG(900, 600) }) });
  const r = await get('https://portal.example/pine'), front = await get('https://portal.example/');
  assert.deepEqual([r.pages, r.price, r.email, r.photos, r.facts.bedrooms], [1, null, null, ['https://portal.example/pine.jpg'], { from: 3, to: 3 }]);
  assert.deepEqual([front.state, front.price, front.photos, front.confirms], ['ok', null, [], false]);
});
test('a business that the map alone cannot prove is asked: its own website decides', () => {
  const ask = (name: string, cat: string, x: Partial<OverturePlace> = {}) => { const b = pickLocal(place(name, cat, x)); return b && `${b.kinds[0]}:${b.style}:${b.listed ? 'listed' : b.ask ? 'ask' : 'held'}`; };
  assert.equal(ask('Pine Lake Marina', 'marina'), 'boat:marina:ask'); assert.equal(ask('Pine Lake Marina', 'marina', { websites: [] }), 'boat:marina:held');
  assert.equal(ask('Pine Boat Rentals', 'boat_rental_and_training', { confidence: 0.4 }), 'boat:boat_rental:ask');
  assert.equal(ask('Reel Fishing Charters', 'tour_operator'), 'boat:boat_charter:ask'); assert.equal(ask('City Limousine Service', 'travel_and_transportation'), 'chauffeur:limousine:ask');
  for (const n of ['Croisieres et Voyages Pine', 'Pine Kayak Flooring', 'Pine Tours']) assert.equal(ask(n, 'travel_agent'), null, n);
  assert.equal(ask('123 Pine Road', 'cottage'), 'stay:cottage:held');
});
test('the site itself proves that a business rents this, or it stays out', () => {
  for (const t of ['Pontoon boat rentals by the day', 'Rent a kayak or canoe', 'We offer fishing charters', 'Location de pontons et chaloupes', 'Kayak and canoe rentals', 'Sunset cruises daily']) assert.ok(confirms(t, 'boat'), t);
  for (const t of ['Slip rental and boat storage. Boat sales and service', 'Sorry, no boat rentals this year', 'We no longer offer pontoon rentals', 'Boat insurance', 'Pontoon boat rentals. We have closed our doors']) assert.ok(!confirms(t, 'boat'), t);
  assert.ok(confirms('Airport limo and executive cars. Get a quote', 'chauffeur') && !confirms('We tint limousines. Get a quote', 'chauffeur') && !confirms('Taxi. Book now', 'chauffeur'));
  assert.ok(confirms('Our cottages. Check-in 3 pm. Book now', 'stay') && !confirms('Banquet rooms. Reserve now', 'stay') && !confirms('Our rooms. Book now. Rates. Permanently closed.', 'stay'));
});
test('facts are read, and an odd one is left out', () => {
  assert.deepEqual(factsIn('Check-in: 3:00 pm, check-out 11 am. Two night minimum on weekends. Open from mid-May to October. Family owned since 1987. Our 12 lakeside cottages', 'stay', 2026),
    { checkin: '15:00', checkout: '11:00', min_nights: 2, season: { from: 5, to: 10 }, since: 1987, family: true, units: 12, homes: ['cottage'] });
  assert.deepEqual(factsIn('Arriv\u00e9e : 16 h, d\u00e9part : 11 h 30. Ouvert de juin \u00e0 septembre. Depuis 1995', 'stay', 2026), { checkin: '16:00', checkout: '11:30', season: { from: 6, to: 9 }, since: 1995 });
  assert.deepEqual(factsIn('Up to 12 passengers. 3 hour minimum. Sleeps 4. Open year round', 'boat', 2026), { max_people: 12, min_hours: 3, year_round: true });
  assert.deepEqual(factsIn('Check in 2 nights. Copyright since 2009. Check-in 9 pm. Call 1 800 555 0101. Our 2 rooms. Since 2099', 'stay', 2026), {});
});
test('bedrooms, kinds of home and opening times', () => {
  assert.deepEqual(factsIn('Two bedroom cottages and a 4-bedroom lakefront house. Housekeeping daily. Condo fees', 'stay', 2026), { bedrooms: { from: 2, to: 4 }, homes: ['house', 'cottage'] });
  const f = structured('<script type="application/ld+json">{"@type":"LocalBusiness","openingHours":["Mo-Fr 09:00-17:00","Sa 10:00-16:00"]}</script>', 'boat').facts;
  assert.deepEqual(f, { hours: [[1, 5, '09:00', '17:00'], [6, 6, '10:00', '16:00']] });
  assert.deepEqual(structured('<script type="application/ld+json">{"@type":"BoatRentalBusiness","openingHoursSpecification":[{"dayOfWeek":["https://schema.org/Saturday","Sunday"],"opens":"08:00:00","closes":"20:00"}]}</script>', 'boat').facts, { hours: [[6, 7, '08:00', '20:00']] });
  assert.deepEqual(factLines({ ...f, bedrooms: { from: 2, to: 4 }, homes: ['house', 'cottage'] }), [['Kinds of place', 'House, Cottage'], ['Bedrooms', '2 to 4'], ['Opening times', 'Mon to Fri 9 am to 5 pm, Sat 10 am to 4 pm']]);
  assert.deepEqual(cleanFacts({ ...f, bedrooms: { from: 5, to: 2 }, homes: ['house', 'x'] }), { homes: ['house'], ...f });
});
test('what a page tells machines is read; a broken block is skipped', () => {
  const ld = (o: unknown) => `<script type="application/ld+json">${typeof o === 'string' ? o : JSON.stringify(o)}</script>`;
  assert.deepEqual(structured(ld('{broken') + ld({ '@graph': [{ '@type': 'Motel', checkinTime: '14:00', checkoutTime: '11:00:00', numberOfRooms: 14, priceRange: '$99 - $189', foundingDate: '1962', amenityFeature: [{ name: 'Swimming pool' }, { name: 'Sauna', value: false }] }] }), 'stay'),
    { facts: { checkin: '14:00', checkout: '11:00', units: 14, since: 1962 }, words: 'Swimming pool', price: 99, images: [] });
  assert.equal(structured(ld({ '@type': 'Motel', priceRange: '$$' }), 'stay').price, null);
});
test('facts read as short lines', () => {
  assert.deepEqual(factLines({ checkin: '15:00', checkout: '11:30', min_nights: 2, season: { from: 5, to: 10 }, since: 1987, family: true }), [['Check-in', 'From 3 pm'], ['Check-out', 'By 11:30 am'], ['Shortest stay', '2 nights'], ['Open', 'May to October'], ['In business since', '1987'], ['Run by', 'A family']]);
  assert.deepEqual(factLines(null), []);
});
test('facts from another site keep our limits', () => {
  assert.deepEqual(cleanFacts({ checkin: '15:00', checkout: '<b>', min_nights: 2, units: 1e9, season: { from: 5, to: 13 }, family: true, year_round: 'yes', note: 'x' }), { checkin: '15:00', min_nights: 2, family: true });
});
test('a price table counts only on a price page that talks of nights', () => {
  assert.deepEqual(tablePrice('https://pine.example/our-rates', 'Rates per night. Queen $119.00 King $149. Pet fee $20. Damage deposit $100. Weekly $700'), { cents: 11900, unit: 'night' });
  assert.equal(tablePrice('https://pine.example/about', 'per night $119 $149'), null); assert.equal(tablePrice('https://pine.example/rates', 'per night $119'), null);
  assert.deepEqual(dayPrice('Half day $300, full day: $450'), { cents: 45000, unit: 'day' }); assert.equal(dayPrice('Full day deposit $100'), null);
});
test('an old address is tried with and without www; a name that no longer exists is gone', async () => {
  const no = (code: string) => Object.assign(new Error('x'), { code });
  const only = (host: string, code = 'ENOTFOUND') => async (u: string) => { if (new URL(u).hostname !== host) throw no(code); return { url: u, status: u.endsWith('robots.txt') ? 404 : 200, type: 'text/html', body: 'Our rooms. Book now. Rates' }; };
  const r = await readSite('http://pine.example/', 'stay', { fetchPage: only('www.pine.example'), pauseMs: 0 }); assert.deepEqual([r.state, r.confirms], ['ok', true]);
  assert.equal((await readSite('http://pine.example/', 'stay', { fetchPage: async (u) => ({ url: u, status: 200, type: 'text/html', body: u.endsWith('robots.txt') ? '' : 'We have closed our doors. Thank you' }), pauseMs: 0 })).state, 'closed');
  assert.equal((await readSite('http://pine.example/', 'stay', { fetchPage: only('none'), pauseMs: 0 })).state, 'gone');
  assert.deepEqual(await readSite('http://pine.example/', 'stay', { fetchPage: only('none', 'ECONNREFUSED'), pauseMs: 0 }).then((x) => [x.state, x.why]), ['down', 'no_connection']);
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

const item: SupplyItem = { id: 'a1', kind: 'boat', title: 'Pontoon', business: 'Pine Boats', town: 'Huntsville', region: 'ON', country: 'CA', lat: 45.33, lng: -79.22, price_cents: 25000, price_unit: 'hour', photos: ['https://boook.ca/files/a.webp'], url: 'https://boook.ca/find/b/pine', home: 'boook', photo_from: null, claimed: true, updated_at: '2026-12-24T00:00:00Z', offers: ['pontoon'], facts: { max_people: 10 } };
test('the feed keeps only well-formed items of its own home', () => {
  assert.deepEqual(cleanItem(item, 'boook'), item);
  for (const bad of [{ url: 'https://evil.example.test/' }, { url: 'javascript:alert(1)' }, { home: 'ajar' }, { kind: 'car' }, { title: '<b>x</b>' }, { updated_at: 'soon' }]) assert.equal(cleanItem({ ...item, ...bad }, 'boook'), null, JSON.stringify(bad));
  assert.deepEqual(cleanItem({ ...item, photos: ['https://pine.example/a.jpg', 'http://pine.example/b.jpg'], photo_from: { name: 'Pine Boats', url: 'https://pine.example/' } }, 'boook')?.photos, ['https://pine.example/a.jpg'], 'a photo of its own website, with its credit');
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
  assert.deepEqual([...seen].sort(), ['./fact-words.ts', './feed.ts', './index.ts', './kinds.ts', './site-facts.ts']);
});

// ---- Quebec's public tourism registry
const HEAD = ['IdentifiantUnique', 'NumeroEnregistrementHebergement', 'CategorieEtablissementHebergementTouristique', 'GenreEtablissement', 'NomEtablissement', 'NumeroVoie', 'Municipalite', 'Environnement', 'Latitude', 'Longitude', 'TelephonePrincipal', 'SiteInternet', 'Courriel',
  'PeriodeOuvertureTypeExploitation', 'PeriodeOuvertureDateDebut', 'PeriodeOuvertureDateFin', 'UnitesNombre', 'Sous-unitesChambresNombre', 'CapaciteMaximaleHebergementNombrePersonnes', 'ServicesAnimauxCompagnie', 'ServicesDisponibles'];
const file = (head: string[], ...rows: Array<Record<string, string>>) => [head, ...rows.map((r) => head.map((h) => r[h] ?? ''))].map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n');
const home = (n: number, x: Record<string, string> = {}) => ({ IdentifiantUnique: `u${n}`, NumeroEnregistrementHebergement: String(n), NomEtablissement: `Chalet du Lac ${n}`, NumeroVoie: '12 chemin Secret', Municipalite: 'Saint-Exemple', Latitude: '46.123456', Longitude: ' -74.654321', TelephonePrincipal: '+1 555 0101', SiteInternet: `https://lac${n}.example.test/`,
  Courriel: 'someone@example.test', PeriodeOuvertureTypeExploitation: 'Annuelle', UnitesNombre: '1', 'Sous-unitesChambresNombre': '3', CapaciteMaximaleHebergementNombrePersonnes: '8', ...x });
test('the registry: a quoted cell may hold the separator, a quote and a line end', () => {
  assert.deepEqual(csvRows('\uFEFFa;"b"\r\n"x;""y""\n2"; z\r\n'), [{ a: 'x;"y"\n2', b: 'z' }]);
});
test('the registry: a home comes in with its facts, and never with its street, email or phone', () => {
  const [r, ...more] = registryRows({ homes: file(HEAD, home(1, { ServicesAnimauxCompagnie: 'Animaux de compagnie admis payant', Environnement: "En forêt|Au bord d'une rivière, d'un lac ou du fleuve" })) });
  assert.equal(more.length, 0);
  assert.deepEqual(r, { id: 'qc-1', name: 'Chalet du Lac 1', region: 'QC', town: 'Saint-Exemple', lat: 46.123456, lng: -74.654321, website: 'https://lac1.example.test/', kind: 'stay', style: 'vacation_rental', phone: null, listed: true, ask: false,
    facts: { homes: ['chalet'], bedrooms: { from: 3, to: 3 }, max_people: 8, year_round: true }, offers: ['pets', 'waterfront'] });
});
test('the registry: a name in capitals is written as people write it', () => {
  const name = (n: string) => registryRows({ homes: file(HEAD, home(1, { NomEtablissement: n })) })[0]!.name;
  assert.equal(name('CHALET LA MONTAGNE'), 'Chalet la Montagne'); assert.equal(name("LE PRESBYTÈRE-DE-LA-MER"), 'Le Presbytère-De-La-Mer'); assert.equal(name("AUBERGE DE L'ÉTOILE"), "Auberge de l'Étoile");
  assert.equal(name('Chalet du LAC'), 'Chalet du LAC'); assert.equal(name('KOA 2'), 'KOA 2');
});
test('the registry: what is left out', () => {
  const n = (...rows: Array<Record<string, string>>) => registryRows({ homes: file(HEAD, ...rows) }).length;
  assert.equal(n(home(1, { SiteInternet: '' })), 0, 'a private home that nobody could check');
  assert.equal(n(home(1, { SiteInternet: 'https://www.airbnb.ca/rooms/1' })), 0, 'only a page on a booking site');
  assert.equal(n(home(1, { GenreEtablissement: 'Établissement de résidence principale' })), 0, 'somebody lives there');
  assert.equal(n(home(1), home(2, { SiteInternet: 'http://www.lac1.example.test' })), 1, 'two homes on one address are one business');
  assert.equal(n(...Array.from({ length: 26 }, (_, i) => home(i + 1, { SiteInternet: `https://portal.example.test/${i}` }))), 0, 'a site with more than 25 registrations is a booking site');
  const hotel = (x: Record<string, string>) => registryRows({ hotels: file(HEAD, home(1, { NomEtablissement: 'Auberge du Lac', SiteInternet: '', ...x }), home(1, { NomEtablissement: 'Auberge du Lac', SiteInternet: '', UnitesNombre: '10' })) });
  assert.deepEqual(hotel({ UnitesNombre: '12' }).map((r) => [r.style, r.phone, r.facts.units]), [['inn', '+1 555 0101', 22]], 'the lines of one hotel are added up, and a hotel may show its phone');
  assert.equal(hotel({ UnitesNombre: '41' }).length, 0, 'more than 50 rooms is not small');
  assert.equal(hotel({ NomEtablissement: 'Comfort Inn Saint-Exemple' }).length, 0, 'a chain');
  assert.throws(() => registryRows({ homes: 'a;b\n1;2' }), /has no column/);
  assert.throws(() => csvRows('a;b\n1;"2'), /came in short/);
  assert.throws(() => csvRows('a;b\n1;2\n3'), /broken lines/);
  assert.equal(registryRows({ inns: file(HEAD, home(1)) })[0]!.phone, null, 'a bed and breakfast is somebody\'s home');
});
test('the registry: a cruise is sure, a paddle place must prove that it rents, a public park never comes in', () => {
  const head = ['IdentifiantUnique', 'NomEtablissement', 'TypeEtablissement', 'Municipalite', 'Latitude', 'Longitude', 'TelephonePrincipal', 'SiteInternet', 'ActivitesRecreativesCulturelles', 'ActivitesSportivesNautiques'];
  const out = (x: Record<string, string>) => registryRows({ outdoors: file(head, { ...home(1), TypeEtablissement: "Sport d'aventure et de plein-air", ...x }) }).map((r) => [r.style, r.listed, r.ask]);
  assert.deepEqual(out({ ActivitesRecreativesCulturelles: 'Croisière / excursion en bateau' }), [['boat_tour', true, false]]);
  assert.deepEqual(out({ ActivitesSportivesNautiques: 'Baignade|Kayak de mer' }), [['paddle_rental', false, true]]);
  assert.deepEqual(out({ ActivitesSportivesNautiques: 'Baignade' }), []);
  assert.deepEqual(out({ TypeEtablissement: 'Parc national du Québec', ActivitesSportivesNautiques: 'Kayak récréatif' }), []);
});

test('a website that a browser reads in another way than a person is not taken in', () => {
  for (const u of ['https://pine-rentals.example.test:x@evil.example.test/', 'https://pine.example.test@evil.example.test', 'pine.example.test:x@evil.example.test', 'https://evil.example.test\\@pine.example.test/', 'https:///evil.example.test', 'https:evil.example.test', 'https://ev il.example.test', 'https://127.0.0.1/', 'https://2130706433/', 'https://localhost', 'javascript:alert(1)', 'ftp://a.example.test', '', null]) assert.equal(plainSite(u), null, String(u));
  for (const u of ['https://www.pine.example.test/shop?a=b@c', 'pine.example.test', 'HTTP://Pine.example.test:8080/']) assert.equal(plainSite(u), u);
  assert.equal(plainSite('https://ch\u00e2let.example.test/'), 'https://xn--chlet-4qa.example.test/');
});

test('an address proves a claim only when no visitor can have written it', () => {
  const sure = (...pages: string[]) => { const m = mailboxes('pine.example'); pages.forEach((h, i) => m.page(h, pageText(h), `https://pine.example/p${i}`)); return m.found().sure; };
  const link = '<p>Email <a href="mailto:pine@gmail.com">pine@gmail.com</a></p>';
  assert.equal(sure(link), true, 'a link the owner put there');
  assert.equal(sure(`<body><p>Hello</p>`, `<footer>Email: pine@gmail.com</footer>`), true, 'the foot of the page');
  assert.equal(sure(`<script type="application/ld+json">{"@type":"BoatRental","email":"pine@gmail.com"}</script><p>Contact pine@gmail.com</p><div class="comments"></div>`), true, 'its own data for machines');
  assert.equal(sure('<p>Email pine@gmail.com</p>'), false, 'free text: anybody could have written it');
  assert.equal(sure(link, '<p>Email other@gmail.com</p>'), false, 'two addresses');
  // what comment software makes of a visitor's words
  for (const [why, h] of Object.entries({
    comment: `<ol class="commentlist"><li id="comment-7"><p>Nice! Contact ${link}</p></li></ol>`, 'foot of a comment': '<article class="comment-body"><footer class="comment-meta">Email <a href="mailto:pine@gmail.com">me</a></footer></article>',
    'guest book': `<h1>Guestbook</h1>${link}`, 'livre d or': `<h1>Livre d'or</h1>${link}`, wrote: `<p>Bob wrote: hello</p>${link}`, count: `<h3>2 Comments</h3>${link}`, widget: `<div id="disqus_thread"></div>${link}`, review: `<div class="review-text">${link}</div>`,
    'data of a visitor': '<p>Email pine@gmail.com</p><script type="application/ld+json">{"@type":"Hotel","review":{"@type":"Review","author":{"@type":"Person","email":"pine@gmail.com"}}}</script>'
  })) assert.equal(sure(h), false, why);
  assert.equal(sure(`<style>.comment{}</style><head><meta name="comments"></head><body>${link}</body>`), true, 'a style or a head says nothing');
  for (const unit of ['<footer>', '<address', '<a class="', 'mailto:', 'a@b.', '<a name="', '{"@type":', 'application/ld+json', '1 ']) { const t = Date.now(), h = unit.repeat(Math.ceil(1_000_000 / unit.length)); sure(h); assert.ok(Date.now() - t < 2500, `slow on ${unit}: ${Date.now() - t}`); }
});
test('the desk of the website\'s own domain is sure beside other addresses, only on a website of its own', () => {
  const found = (whole: boolean, ...pages: string[]) => on('www.pine.example', whole, ...pages), on = (host: string, whole: boolean, ...pages: string[]) => { const m = mailboxes(host); pages.forEach((h, i) => m.page(h, pageText(h), `https://${host}/${i ? `p${i}` : whole ? '' : 'pine'}`)); return m.found(); };
  const at = (e: string) => `<p>Email <a href="mailto:${e}">${e}</a></p>`, desk = at('info@pine.example');
  assert.deepEqual(found(true, desk, at('chef@pine.example') + at('pine@gmail.com')), { email: 'info@pine.example', url: 'https://www.pine.example/', sure: true });
  assert.equal(found(false, desk, at('chef@pine.example')).sure, false, 'a page inside a portal: the desk is the portal\'s');
  assert.equal(on('mary.pine.example', true, desk, at('mary@gmail.com')).sure, false, 'a subdomain: the desk is the platform\'s');
  assert.equal(found(true, at('pine@gmail.com'), at('oak@gmail.com')).sure, false, 'two addresses, none at its own domain');
  assert.equal(found(true, at('bookkeeper@pine.example'), at('mary@pine.example')).sure, false, 'a person, not the desk');
  assert.equal(found(true, `<h3>2 Comments</h3>${desk}`, at('pine@gmail.com')).sure, false, 'only where a visitor writes');
});
test('the contact page is found when the menu has the old form of its address, or no link we can read', async () => {
  const site = async (front: string, contact = '/contact-us') => {
    const web: Record<string, string> = { '/': front, [contact]: '<footer>info@pine.example</footer>' };
    return readSite('https://www.pine.example/', 'stay', { pauseMs: 0, fetchPage: async (u) => { const x = new URL(u), body = x.origin === 'https://www.pine.example' ? web[x.pathname] : undefined; return { url: u, status: body === undefined ? 404 : 200, type: 'text/html', body: body ?? '' }; } });
  };
  assert.equal((await site('<a href="http://pine.example/contact-us">Contact</a>')).email, 'info@pine.example');
  assert.equal((await site('<a href="https://other.example/contact-us">Contact</a>')).email, null, 'another website is not read');
  assert.equal((await site('<p>A motel by the lake</p>', '/contact')).email, 'info@pine.example');
});
test('better rules read a map release once more', () => {
  const mark = readMark('2026-12-16.0');
  assert.notEqual(mark, '2026-12-16.0');
  assert.equal(mark.slice(0, 10), '2026-12-16', 'the date stays in front: the databases read it');
  assert.match(mark, /^[0-9.-]*$/, 'infra/lib/jobs.sh keeps only these signs');
});
test('the claim rules know the same mail providers as the reader', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.ok((await readFile(new URL('../sql/claim.sql.tmpl', import.meta.url), 'utf8')).includes(`(${MAIL_PROVIDERS})`));
});
