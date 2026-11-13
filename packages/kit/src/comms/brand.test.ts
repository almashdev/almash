import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandBadge, callTimer, greetingFor, missedCallText, notesFor, ringList, scriptsFor, visibleCalls, type LiveCall } from './calls.ts';
import { brandByDigit, menuPrompt, resolveBrand, type Brand } from './brand.ts';
import { applyKeyword, composeText, inbox, isStart, isStop, maySend, unreadByBrand, type Thread } from './messages.ts';
import { parseQuo, signQuoForTest, verifyQuo } from './quo.ts';
import { cleanLead, dedupeKey } from '../track/leads.ts';
import { intentScoreByBrand } from '../track/signals.ts';

const B = (id: string, name: string, digit: string): Brand => ({ id, name, menuDigit: digit, greetings: { unknown: `Thank you for calling ${name}, this is {staff}, how can I help?`, customer: `Hi {caller}, this is {staff} at ${name}.` }, signature: `${name} team`, optOutLine: `Reply STOP to stop ${name} texts.`, hoursLine: 'Mon to Fri 9 to 5' });
const brands = [B('zillions', 'Zillions Cleaning', '1'), B('cleanguys', 'CleanGuys', '2')];
const NOW = Date.UTC(2026, 10, 12, 15, 0), DAY = 86_400_000;

test('brand resolution: menu beats source beats history beats staff; ambiguity is flagged', () => {
  const history = [{ brand: 'zillions', at: NOW - 5 * DAY, kind: 'order' as const }, { brand: 'cleanguys', at: NOW - 2 * DAY, kind: 'message' as const }];
  assert.deepEqual(resolveBrand({ brands, menuDigit: '1', source: { brand: 'cleanguys', at: NOW - 60_000 }, history, now: NOW }), { brand: 'zillions', how: 'menu', ambiguous: false, others: ['cleanguys'] });
  assert.equal(resolveBrand({ brands, source: { brand: 'zillions', at: NOW - 60_000 }, history, now: NOW }).how, 'source');
  assert.equal(resolveBrand({ brands, source: { brand: 'zillions', at: NOW - 3600_000 }, history, now: NOW }).brand, 'cleanguys', 'an old click does not count');
  assert.deepEqual(resolveBrand({ brands, history, now: NOW }), { brand: 'cleanguys', how: 'history', ambiguous: true, others: ['zillions'] });
  assert.equal(resolveBrand({ brands, history: [{ brand: 'zillions', at: NOW - 200 * DAY, kind: 'order' }], now: NOW }).brand, null);
  assert.equal(resolveBrand({ brands, staffChoice: 'zillions', now: NOW }).how, 'staff'); assert.equal(resolveBrand({ brands, staffChoice: 'nope', now: NOW }).brand, null);
  assert.equal(brandByDigit(brands, '2')!.id, 'cleanguys'); assert.equal(brandByDigit(brands, '9'), null); assert.equal(menuPrompt(brands), 'For Zillions Cleaning, press 1. For CleanGuys, press 2.');
});

const call = (o: Partial<LiveCall> = {}): LiveCall => ({ id: 'c1', thread_id: 't1', number: '+14165550142', display: '(416) 555-0142', at: '2026-11-12T15:00:00Z', answered_at: null, ended_at: null, missed: false, live: true, kind: 'customer', who: 'Pat Example', lead_id: null, brand: 'zillions', brand_how: 'history', brand_ambiguous: true, other_brands: ['cleanguys'], customer: { id: 'x', name: 'Pat Example', summary: null }, ...o });
test('pop-up: brand badge, brand greeting, brand scripts and notes', () => {
  assert.deepEqual(brandBadge(call(), brands), { label: 'Zillions Cleaning', note: 'last spoke with us about it; also 1 other', needsPick: false });
  assert.equal(brandBadge(call({ brand: null, brand_how: 'none' }), brands).needsPick, true);
  assert.equal(greetingFor(call(), brands, 'Sam', 'Thank you for calling, who am I speaking with?'), 'Hi Pat, this is Sam at Zillions Cleaning.');
  assert.equal(greetingFor(call({ kind: 'unknown', customer: null, who: '(416) 555-0142' }), brands, 'Sam', 'neutral'), 'Thank you for calling Zillions Cleaning, this is Sam, how can I help?');
  assert.equal(greetingFor(call({ brand: null }), brands, 'Sam', 'Thank you for calling, which company are you after?'), 'Thank you for calling, which company are you after?');
  const s = scriptsFor(call(), { zillions: { situations: [{ code: 'a', title: 'A', steps: [] }], faq: [] }, cleanguys: { situations: [{ code: 'b', title: 'B', steps: [] }], faq: [] }, '*': { situations: [{ code: 'c', title: 'C', steps: [] }], faq: [] } });
  assert.deepEqual(s.situations.map((x) => x.code), ['a', 'c']);
  const n = notesFor(call(), [{ id: '1', brand: 'zillions', body: 'a', at: '2026-01-01', author: '', role: '', from_call: false }, { id: '2', brand: 'cleanguys', body: 'secret', at: '2026-01-02', author: '', role: '', from_call: false }]);
  assert.deepEqual([n.shown.map((x) => x.id), n.hiddenOtherBrands], [['1'], 1]);
  assert.equal(callTimer({ at: '2026-11-12T15:00:00Z', answered_at: null, ended_at: null }, Date.parse('2026-11-12T15:02:05Z')), '2:05');
  assert.equal(visibleCalls([call({ id: 'a' }), call({ id: 'b', at: '2026-11-12T16:00:00Z' })], { a: 1 }).length, 1);
});

test('who rings and the missed-call text follow the brand', () => {
  const agents = [{ id: '1', name: 'A', brands: ['zillions'], onDuty: true }, { id: '2', name: 'B', brands: ['cleanguys'], onDuty: true }, { id: '3', name: 'C', brands: ['zillions'], onDuty: false }];
  assert.deepEqual(ringList('zillions', agents).map((a) => a.id), ['1']); assert.deepEqual(ringList(null, agents).map((a) => a.id), ['1', '2']);
  const q = { from: 21, until: 8, offsetMinutes: -300 };
  const base = { call: call({ missed: true, live: false }), brand: brands[0]!, thread: { optedOut: false }, sentToday: false, now: NOW, quiet: q };
  assert.match(missedCallText(base)!, /This is Zillions Cleaning\..*\n- Zillions Cleaning team$/);
  assert.equal(missedCallText({ ...base, brand: null }), null); assert.equal(missedCallText({ ...base, thread: { optedOut: true } }), null); assert.equal(missedCallText({ ...base, sentToday: true }), null);
  assert.equal(missedCallText({ ...base, now: Date.UTC(2026, 10, 12, 4, 0) }), null, 'quiet hours');
});

test('texts: threads are per brand; STOP only stops the brand replied to; signature and opt-out line per brand', () => {
  const t = (id: string, brand: string | null, unread = 0, lastAt = 1): Thread => ({ id, phone: '+14165550142', brand, lastAt, unread, optedOut: false });
  const threads = [t('1', 'zillions', 2, 5), t('2', 'cleanguys', 1, 9), t('3', null, 4, 1)];
  const after = applyKeyword(threads, '+14165550142', 'zillions', 'STOP.');
  assert.deepEqual(after.map((x) => x.optedOut), [true, false, false]); assert.deepEqual(applyKeyword(after, '+14165550142', 'zillions', 'start').map((x) => x.optedOut), [false, false, false]);
  assert.equal(isStop(' Stop '), true); assert.equal(isStop('please stop by'), false); assert.equal(isStart('yes'), false);
  assert.deepEqual(inbox(threads, 'zillions').map((x) => x.id), ['1']); assert.deepEqual(inbox(threads).map((x) => x.id), ['2', '1', '3']); assert.deepEqual(inbox(threads, 'untagged').map((x) => x.id), ['3']);
  assert.deepEqual(unreadByBrand(threads), { zillions: 2, cleanguys: 1, untagged: 4 });
  assert.equal(composeText(brands[1]!, ' Hi ', 'marketing'), 'Hi\n- CleanGuys team\nReply STOP to stop CleanGuys texts.');
  assert.deepEqual(maySend(after[0]!, 'transactional', true), { ok: false, reason: 'opted_out' }); assert.deepEqual(maySend(null, 'marketing', false), { ok: false, reason: 'no_consent' });
});

test('Quo: signature verified on the raw body; events normalised; unknown types ignored', () => {
  const secret = Buffer.from('shared-secret').toString('base64'); const now = 1_800_000_000_000;
  const body = JSON.stringify({ id: 'EV1', type: 'call.completed', data: { object: { id: 'AC1', direction: 'incoming', from: '+14165550142', to: ['+14165550100'], status: 'missed', createdAt: '2026-11-12T15:00:00Z', ivr: { digit: '2' } } } });
  const hdr = signQuoForTest(secret, body, now);
  assert.equal(verifyQuo({ secret, header: hdr, rawBody: body, now }).ok, true);
  assert.deepEqual(verifyQuo({ secret, header: hdr, rawBody: body + ' ', now }), { ok: false, reason: 'bad_signature' }); assert.deepEqual(verifyQuo({ secret, header: hdr, rawBody: body, now: now + 1e7 }), { ok: false, reason: 'stale' });
  assert.deepEqual(verifyQuo({ secret: undefined, header: hdr, rawBody: body }), { ok: false, reason: 'no_secret' }); assert.deepEqual(verifyQuo({ secret, header: 'x', rawBody: body, now }), { ok: false, reason: 'bad_format' });
  const e = parseQuo(body)!; assert.equal(e.kind, 'call'); if (e.kind === 'call') { assert.equal(e.missed, true); assert.equal(e.number, '+14165550142'); assert.equal(e.line, '+14165550100'); assert.equal(e.menuDigit, '2'); }
  const m = parseQuo(JSON.stringify({ type: 'message.received', data: { object: { id: 'M1', direction: 'incoming', from: '+14165550142', to: ['+14165550100'], text: 'STOP', createdAt: '2026-11-12T15:00:00Z' } } }))!; assert.equal(m.kind, 'message');
  assert.equal(parseQuo('{"type":"contact.updated","data":{"object":{"id":"x","from":"y"}}}'), null); assert.equal(parseQuo('nope'), null);
});

test('leads and signals carry the brand', () => {
  const r = cleanLead({ email: 'a@b.test', brand: 'zillions' }); assert.ok(r.ok && r.lead.brand === 'zillions'); assert.ok(cleanLead({ email: 'a@b.test', brand: 'Bad Brand!' }).ok && (cleanLead({ email: 'a@b.test', brand: 'Bad Brand!' }) as { lead: { brand: null } }).lead.brand === null);
  assert.notEqual(dedupeKey({ email: 'a@b.test', phone: null, form: 'f', brand: 'zillions' }, 'd'), dedupeKey({ email: 'a@b.test', phone: null, form: 'f', brand: 'cleanguys' }, 'd'));
  const by = intentScoreByBrand([{ k: 'quote_start', at: NOW, brand: 'zillions' }, { k: 'page_view', at: NOW }], NOW, 'cleanguys'); assert.deepEqual(Object.keys(by).sort(), ['cleanguys', 'zillions']);
});
