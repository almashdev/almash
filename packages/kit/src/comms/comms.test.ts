import { test } from 'node:test';
import assert from 'node:assert/strict';
import { callerTitle, greetingFor, itemsView, missedCallText, notesView, recordTabs, ringList, scriptTabs, tagChoice, visibleCalls, type LiveCall } from './calls.ts';
import { greeting, lookupAll, routeCaller, type Brand, type BusinessRecord, type OpenItem } from './brand.ts';
import { applyKeyword, composeText, inbox, isStart, isStop, maySend, noReplyNeeded, unreadTotal, type Thread } from './messages.ts';
import { cleanLead } from '../track/leads.ts';
import { readTextStops, textStopsRoute } from './text-stops.ts';

const brands: Brand[] = [{ id: 'zillions', name: 'Zillions Cleaning' }, { id: 'cleanguys', name: 'CleanGuys', hoursLine: 'Mon to Fri 9 to 5' }];
const NOW = Date.UTC(2026, 10, 12, 15, 0), DAY = 86_400_000;
const item = (o: Partial<OpenItem>): OpenItem => ({ kind: 'lead', id: 'i', label: 'x', brand: 'zillions', status: 'new', at: NOW, open: true, ...o });

const rec = (brand: string, items: OpenItem[], name = 'Pat Example'): BusinessRecord => ({ brand, customerId: `${brand}-1`, name, items });

test('routing by which business database the number exists in', async () => {
  assert.deepEqual([routeCaller([], brands).mode, routeCaller([], brands).tagged], ['none', null]);
  const one = routeCaller([rec('cleanguys', [])], brands); assert.deepEqual([one.mode, one.tagged], ['one', 'cleanguys']);
  const two = routeCaller([rec('zillions', [item({ brand: 'zillions', at: NOW - 5 * DAY })]), rec('cleanguys', [item({ brand: 'cleanguys', at: NOW - DAY })])], brands);
  assert.deepEqual([two.mode, two.tagged, two.records.map((r) => r.brand)], ['several', 'cleanguys', ['cleanguys', 'zillions']]);
  const open = routeCaller([rec('zillions', [item({ brand: 'zillions', at: NOW - 5 * DAY })]), rec('cleanguys', [item({ brand: 'cleanguys', at: NOW - DAY, open: false })])], brands);
  assert.equal(open.tagged, 'zillions', 'an open item beats a newer closed one');
  assert.equal(routeCaller([rec('gone', [])], brands).mode, 'none', 'unknown businesses are ignored');
  // the live lookup asks every business; a failing or slow one is reported, never blocking
  const m = await lookupAll('+14165550142', { zillions: async () => rec('x', [item({})]), cleanguys: async () => null, ajar: async () => { throw new Error('down'); } }, [...brands, { id: 'ajar', name: 'AJAR' }], 200);
  assert.deepEqual([m.mode, m.tagged, m.unreachable], ['one', 'zillions', ['ajar']]);
  const slow = await lookupAll('+1', { zillions: () => new Promise(() => {}) }, brands, 20); assert.deepEqual([slow.mode, slow.unreachable], ['none', ['zillions']]);
});
const call = (o: Partial<LiveCall> = {}): LiveCall => ({ id: 'c1', thread_id: 't1', number: '+14165550142', display: '(416) 555-0142', at: '2026-11-12T15:00:00Z', answered_at: null, ended_at: null, missed: false, live: true, match: routeCaller([rec('zillions', [item({ id: 'a', brand: 'zillions', kind: 'job', label: 'Mug order' }), item({ id: 'c', brand: null, label: 'Loose lead', at: NOW - 2 * DAY })]), rec('cleanguys', [item({ id: 'b', brand: 'cleanguys', kind: 'booking', label: 'Deep clean', open: false, at: NOW - DAY })])], brands), past: { calls: 3, texts: 5, lastAt: null }, notes: [{ id: '1', brand: 'zillions', body: 'a', at: '2026-01-01', author: '', from_call: false }, { id: '2', brand: 'cleanguys', body: 'b', at: '2026-01-02', author: '', from_call: true }, { id: '3', brand: null, body: 'c', at: '2026-01-03', author: '', from_call: false }], ...o });
test('pop-up: one person across all businesses, every item and note labelled; greeting has no business', () => {
  const c = call();
  assert.equal(callerTitle(c), 'Pat Example'); assert.equal(callerTitle(call({ match: routeCaller([], brands) })), 'Unknown caller');
  assert.deepEqual(itemsView(c, brands).map((i) => [i.id, i.label_brand]), [['a', 'Zillions Cleaning'], ['c', 'Not tagged'], ['b', 'CleanGuys']]);
  assert.deepEqual(notesView(c, brands).map((n) => [n.id, n.label_brand]), [['3', 'Not tagged'], ['2', 'CleanGuys'], ['1', 'Zillions Cleaning']]);
  assert.equal(greetingFor(c, 'Sam'), 'Hi Pat, this is Sam. How can I help?'); assert.equal(greetingFor(call({ match: routeCaller([], brands) }), 'Sam'), 'Hello, this is Sam. How can I help?');
  for (const b of brands) assert.ok(!greeting('Sam', 'Pat').includes(b.name));
  assert.equal(visibleCalls([call({ id: 'a' }), call({ id: 'b' })], { a: 1 }).length, 1);
});
test('tag choice follows the match; several matches show each record, default first, staff can switch', () => {
  const c = call(), t = tagChoice(c, brands);
  assert.equal(t.suggested, 'zillions'); assert.deepEqual(t.options.map((o) => o.id), ['zillions', 'cleanguys', null]);
  assert.equal(tagChoice(call({ match: routeCaller([], brands) }), brands).suggested, null);
  assert.deepEqual(recordTabs(c, brands).map((r) => [r.record.brand, r.active]), [['zillions', true], ['cleanguys', false]]);
  assert.equal(recordTabs(c, brands, 'cleanguys').find((r) => r.active)!.record.brand, 'cleanguys'); assert.equal(recordTabs(c, brands, 'nope').find((r) => r.active)!.record.brand, 'zillions');
});
test('script tabs: one per business, default tab is the suggestion, staff can switch', () => {
  const all = { zillions: { situations: [], faq: [] }, cleanguys: { situations: [], faq: [] }, '*': { situations: [], faq: [] } };
  assert.deepEqual(scriptTabs(brands, all, 'cleanguys').map((t) => [t.id, t.active]), [['zillions', false], ['cleanguys', true], ['*', false]]);
  assert.equal(scriptTabs(brands, all, 'cleanguys', 'zillions').find((t) => t.active)!.id, 'zillions');
  assert.equal(scriptTabs(brands, all, null).find((t) => t.active)!.id, 'zillions'); assert.equal(scriptTabs(brands, all, 'nope')[0]!.active, true);
  assert.equal(scriptTabs(brands, { '*': all['*'] }, 'zillions')[0]!.label, 'All businesses');
});

test('every call rings everyone on duty', () => {
  assert.deepEqual(ringList([{ id: '1', name: 'A', onDuty: true }, { id: '2', name: 'B', onDuty: true }, { id: '3', name: 'C', onDuty: false }]).map((a) => a.id), ['1', '2']);
});
test('missed-call text: signed with a name only, once a day, not in quiet hours', () => {
  const q = { from: 21, until: 8, offsetMinutes: -300 }, base = { call: { missed: true }, signer: 'Sam', sentToday: false, now: NOW, quiet: q };
  const t = missedCallText(base)!; assert.match(t, /^Sorry we missed your call\..*\n- Sam$/); for (const b of brands) assert.ok(!t.includes(b.name));
  assert.match(missedCallText({ ...base, hoursLine: 'Mon to Fri 9 to 5' })!, /\(Mon to Fri 9 to 5\)/);
  assert.equal(missedCallText({ ...base, sentToday: true }), null); assert.equal(missedCallText({ ...base, now: Date.UTC(2026, 10, 12, 4, 0) }), null); assert.equal(missedCallText({ ...base, call: { missed: false } }), null);
});

test('texts: one thread per number; STOP stops marketing from every business, transactional about an open item still goes', () => {
  const t = (id: string, phone: string, unread = 0, lastAt = 1): Thread => ({ id, phone, lastAt, unread, marketingOptOut: false });
  const threads = [t('1', '+14165550142', 2, 5), t('2', '+14165550199', 1, 9)];
  const after = applyKeyword(threads, '+14165550142', 'STOP.');
  assert.deepEqual(after.map((x) => x.marketingOptOut), [true, false]); assert.deepEqual(applyKeyword(after, '+14165550142', 'start').map((x) => x.marketingOptOut), [false, false]);
  assert.deepEqual(applyKeyword(threads, '+14165550142', 'hello').map((x) => x.marketingOptOut), [false, false]);
  assert.equal(isStop(' Stop '), true); assert.equal(isStop('please stop by'), false); assert.equal(isStart('yes'), false);
  assert.deepEqual(inbox(threads).map((x) => x.id), ['2', '1']); assert.equal(unreadTotal(threads), 3);
  assert.equal(composeText(' Hi ', 'Sam', 'transactional'), 'Hi\n- Sam'); assert.equal(composeText('Hi', 'Sam', 'marketing'), 'Hi\n- Sam\nReply STOP to stop marketing texts.');
  assert.equal(composeText('Hi', 'Sam', 'transactional', 'Cleanly'), 'Hi\n- Sam, Cleanly');
  assert.deepEqual(maySend(after[0]!, 'marketing', { marketingConsent: true }), { ok: false, reason: 'opted_out' });
  assert.deepEqual(maySend(after[0]!, 'transactional', { aboutOpenItem: true }), { ok: true });
  assert.deepEqual(maySend(null, 'marketing', {}), { ok: false, reason: 'no_consent' }); assert.deepEqual(maySend(null, 'transactional', {}), { ok: false, reason: 'no_open_item' });
});

test('a lead carries the business as an optional tag', () => {
  const r = cleanLead({ email: 'a@b.test', brand: 'zillions' }); assert.ok(r.ok && r.lead.brand === 'zillions');
  const u = cleanLead({ email: 'a@b.test' }); assert.ok(u.ok && u.lead.brand === null);
});

test('hub call intent: E.164, a hub staff id, a short about; signed POST; never throws', async () => {
  const { hubCallBody, requestHubCall } = await import('./hub-call.ts');
  const staff = '0b8f6a52-6c1e-4c3b-9d7e-2a1f3c4d5e6f';
  assert.equal(hubCallBody({ to: 'nope', staffId: staff }).ok, false);
  assert.equal(hubCallBody({ to: '416 555 0142', staffId: 'x' }).ok, false);
  const ok = hubCallBody({ to: '416 555 0142', staffId: staff, about: { kind: 'job', id: 'J-12' }, name: ' Sam ' });
  assert.deepEqual(ok, { ok: true, body: { to: '+14165550142', staff_id: staff, about: { kind: 'job', id: 'J-12' }, name: 'Sam' } });
  assert.deepEqual(hubCallBody({ to: '+14165550142', staffId: staff, about: { kind: 'Bad Kind', id: '1' } }), { ok: true, body: { to: '+14165550142', staff_id: staff, about: null, name: null } });
  assert.equal((await requestHubCall(null, { to: '+14165550142', staffId: staff })).ok, false);
  let seen: Headers | null = null;
  const f = (async (_u: string, init: RequestInit) => { seen = new Headers(init.headers); return new Response(JSON.stringify({ data: { id: 'i1', url: 'https://hub.example.test/phone/call/i1' } }), { status: 200 }); }) as unknown as typeof fetch;
  assert.deepEqual(await requestHubCall({ base: 'http://hub:3000', keyId: 'k', secret: 's'.repeat(32) }, { to: '+14165550142', staffId: staff }, f), { ok: true, id: 'i1', url: 'https://hub.example.test/phone/call/i1' });
  assert.match(seen!.get('x-almash-signature') ?? '', /^v1=/);
  const down = (async () => { throw new Error('down'); }) as unknown as typeof fetch;
  assert.equal((await requestHubCall({ base: 'http://hub:3000', keyId: 'k', secret: 's'.repeat(32) }, { to: '+14165550142', staffId: staff }, down)).ok, false);
});

test('hub history: a signed GET for this business\'s customer; never throws', async () => {
  const { hubCommsHistory } = await import('./hub-history.ts');
  assert.equal((await hubCommsHistory(null, { customerId: 'c1' })).ok, false);
  const cfg = { base: 'http://hub:3000', keyId: 'k', secret: 's'.repeat(32) };
  assert.equal((await hubCommsHistory(cfg, {})).ok, false);
  let url = ''; let sig = '';
  const f = (async (u: string, init: RequestInit) => { url = u; sig = new Headers(init.headers).get('x-almash-signature') ?? ''; return new Response(JSON.stringify({ data: { events: [], notes: [] } })); }) as unknown as typeof fetch;
  assert.deepEqual(await hubCommsHistory(cfg, { customerId: 'c1', phone: '+15550100111' }, f), { ok: true, data: { events: [], notes: [] } });
  assert.equal(url, 'http://hub:3000/internal/v1/comms/history?customer_id=c1&phone=%2B15550100111');
  assert.match(sig, /^v1=/);
});

test('texts that need no reply: STOP, START, codes and automatic replies; a customer\'s words are never skipped', () => {
  assert.equal(noReplyNeeded('STOP'), 'stop'); assert.equal(noReplyNeeded('unstop'), 'start');
  assert.equal(noReplyNeeded('G-482913 is your Google verification code.'), 'code');
  assert.equal(noReplyNeeded('Your Example login code is 5521. Do not share it.'), 'code');
  assert.equal(noReplyNeeded('482913 is your one-time code'), 'code');
  assert.equal(noReplyNeeded("I'm driving with Do Not Disturb on. I'll see your message when I get where I'm going."), 'auto');
  assert.equal(noReplyNeeded('Automatic reply: away until Monday'), 'auto');
  assert.equal(noReplyNeeded('The door code 1234 does not work'), null);
  assert.equal(noReplyNeeded('Can you come Tuesday at 1030?'), null);
  assert.equal(noReplyNeeded('What is the code for the gate?'), null);
  // automatic replies: only the exact iOS sentence and an "Automatic reply:" start
  assert.equal(noReplyNeeded("I'm driving with Do Not Disturb While Driving turned on. I'll see your message when I get where I'm going."), 'auto');
  assert.equal(noReplyNeeded('Auto-reply: I am away'), 'auto');
  assert.equal(noReplyNeeded("I'm driving, call me at 5"), null);
  assert.equal(noReplyNeeded("I'm out of office Thursday, can you come Friday?"), null);
  assert.equal(noReplyNeeded('Thanks, this is an automated looking quote but please confirm Tuesday'), null);
  // short code texts
  assert.equal(noReplyNeeded('Your code: 4821'), 'code');
  assert.equal(noReplyNeeded('Code: 4821'), 'code');
  assert.equal(noReplyNeeded('4821 is your Example code'), 'code');
  assert.equal(noReplyNeeded('Use 4821 to log in'), 'code');
  assert.equal(noReplyNeeded('Use 4821 to sign in.'), 'code');
  assert.equal(noReplyNeeded('Use 4821 pounds of salt'), null);
  assert.equal(noReplyNeeded('The door code: 1234 fails'), null);
});

test('the STOP list from the hub: whole and clean, or nothing is saved', async () => {
  assert.deepEqual(readTextStops({ numbers: ['+15550100144', '+15550100144'] }), ['+15550100144']);
  assert.deepEqual(readTextStops({ numbers: [] }), []);
  for (const bad of [null, {}, { numbers: '+15550100144' }, { numbers: ['+15550100144', '555'] }]) assert.throws(() => readTextStops(bad));
  let saved: string[] | null = null;
  const route = textStopsRoute(async (n) => { saved = n; });
  await assert.rejects(route.handle({ body: { numbers: [1] } } as never));
  assert.equal(saved, null);
  assert.deepEqual(await route.handle({ body: { numbers: ['+15550100144'] } } as never), { data: { kept: 1 } });
  assert.deepEqual(saved, ['+15550100144']);
});

test('REQ-150: an automatic text fits in 300 letters, in whole sentences, with its link', async () => {
  const { fitText, TEXT_MAX } = await import('./messages.ts');
  const short = 'Your visit is on Monday. See you then.';
  assert.equal(fitText(short), short);
  const filler = Array.from({ length: 8 }, (_, i) => `Line ${i + 1} tells one more thing about the visit to your home.`).join(' ');
  const long = fitText(`Your payment did not go through. ${filler} Pay here: https://example.test/p/1`);
  assert.ok(long.length <= TEXT_MAX); assert.match(long, /^Your payment did not go through\. Line 1 .*home\. .*Pay here: https:\/\/example\.test\/p\/1$/);
  assert.equal(fitText(`You have news:\n- One thing.\n- Another thing.\n${filler}`).includes('Another'), false);
  assert.ok(fitText(`You have news:\n- One thing.\n- Another thing.\n${filler}`).includes('- One thing.'));
  assert.ok(fitText(`Come to 12 St. Example Street. ${filler}`).startsWith('Come to 12 St. Example Street.'));
  assert.equal(fitText('a'.repeat(301)), '');
});

test('REQ-150: what is left out never makes the rest untrue, and how to stop always stays (the same cases run on app.text_fit in sql/tests/78_text_fit.sql)', async () => {
  const { fitText } = await import('./messages.ts');
  const more = Array.from({ length: 4 }, (_, i) => `Line ${i + 1} tells one more thing about the visit to your home.`).join(' '), long = 'and a second paper that shows the same name and address as the one before it, printed this year';
  const need = `Please bring all of these:\n- Your licence, ${long}\n- Your contract, ${long}\n- Your card, ${long}`;
  assert.equal(fitText(`${need}\nSee https://example.test/p`), 'See https://example.test/p');
  assert.equal(fitText(`${need}\nSee https://example.test/p\nText STOP to end these messages.`), 'See https://example.test/p\nText STOP to end these messages.');
  assert.equal(fitText(need), '');
  assert.equal(fitText(`Your papers:\n- Your licence, ${long}\n- Your contract, ${long}\n- Your card, ${long}\nWe need all of them.\nSee https://example.test/p`), 'See https://example.test/p');
  const cond = fitText(`Your visit is on Monday. ${more.slice(0, 180)} You get the money back. Only when the room is clean and the keys are in the box by the door at noon on that day. Bye.`);
  assert.ok(!cond.includes('money back') && cond.startsWith('Your visit is on Monday.') && cond.endsWith('Bye.'), cond);
  const first = `Your deposit comes back tomorrow. Unless ${'the room is not as it was '.repeat(11)}today.`;
  assert.equal(fitText(`${first} Read more: https://example.test/d`), 'Read more: https://example.test/d'); assert.equal(fitText(first), '');
  for (const stop of ['Text STOP to end.', 'To unsubscribe, answer this text.', 'You can opt out at any time.', 'Reply with stop and we stop.', 'If you no longer want these, tell us.']) { const r = fitText(`We have news. ${more} ${more} ${stop}`); assert.ok(r.endsWith(stop) && r.length <= 300, r); }
});
