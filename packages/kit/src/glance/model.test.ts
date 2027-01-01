import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atLeast, boardProps, boardTimeline, liveNow, lookOf, fitPics, pathOk, PIC_MAX, pickLive, picOk, picsOf, safeGlance, sayer, textProblem, timeWords, type Board, type GlanceView, type Live, type Vocab } from './model.ts';

const V: Vocab = { phrases: { way: 'Your crew is on the way', job: 'Job {ref}', left: '{n} jobs today', next: '{item} at {time}', none: 'Nothing booked', short: 'On the way', lead: 'Next visit' }, items: ['Window cleaning', 'Power washing'] };
const NOW = Date.parse('2027-01-15T15:00:00Z');
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();
const live = (x: Partial<Live> = {}): Live => ({ kind: 'visit', id: 'a1', icon: 'route', title: 'Your crew is on the way', step: 'Job CG-10842', short: 'On the way', startsAt: null, endsAt: at(30), staleAt: null, path: '/account/jobs/a1', ...x });
const board: Board = { title: 'Next visit', path: '/account', lead: { value: 'Today', label: 'Window cleaning', icon: 'home', tone: 'brand', until: null, path: '/account' }, rows: [], nothing: 'Nothing booked' };

test('an amount, a name, a phone number, an email or an address never passes, whoever wrote it', () => {
  const loose: Vocab = { phrases: { a: 'Pay $120', b: '(416) 555-0134', c: 'a@example.test', d: '12 Maple Leaf Road', e: 'M5V 2T6', f: 'Total 120.50', g: '50 USDT sent', h: '416-555-0134', i: '7 Main St' } };
  for (const p of Object.values(loose.phrases)) assert.notEqual(textProblem(p, loose), null, p);
  // a name is refused because it is no phrase of the brand
  assert.equal(textProblem('Maria Lopez', V), "not one of the brand's own phrases");
  assert.equal(textProblem('Job for Maria', V), "not one of the brand's own phrases");
  assert.equal(textProblem('Garden shed cleaning at 9:30 a.m.', V), "not one of the brand's own phrases", 'an item off the list');
  for (const good of ['Your crew is on the way', 'Job CG-10842', 'Job CG-J-1001', '3 jobs today', 'Window cleaning at 9:30 a.m.', 'Power washing at Fri, Jan 2', 'Today', '12', '']) assert.equal(textProblem(good, V), null, good);
});

test('safeGlance takes out what may not leave the app and says why without repeating it', () => {
  const v: GlanceView = { at: at(0), live: [live(), live({ id: 'b2', step: 'Maria is home' }), live({ id: 'c3', path: 'https://example.test' }), live({ id: 'no way' })],
    board: { ...board, rows: [{ title: 'Job CG-1', note: '', time: '9:30 a.m.', icon: 'job', tone: 'brand', path: '/account/jobs/1' }, { title: '12 Maple Leaf Road', note: '', time: '', icon: 'job', tone: 'brand', path: '/account' }] } };
  const r = safeGlance(v, V);
  assert.deepEqual(r.view.live.map((l) => l.id), ['a1']);
  assert.equal(r.view.board!.rows.length, 1);
  assert.equal(r.refused.length, 4);
  assert.ok(!r.refused.join().includes('Maria') && !r.refused.join().includes('Maple'));
  assert.equal(safeGlance({ ...v, board: { ...board, lead: { ...board.lead, value: '$1,240' } } }, V).view.board, null);
});

test('inside a phrase a day is written small: "Answer by tomorrow"', () => {
  const W: Vocab = { phrases: { by: 'Answer by {time}', item: '{item}, by {time}', ref: '{ref}, {time}', start: '{time} at the door' }, items: ['iPhone 13'] }, say = sayer(W);
  const all = [say('by', { time: 'Tomorrow' }), say('item', { item: 'iPhone 13', time: 'Today' }), say('ref', { ref: 'BB-7K3M', time: 'Tomorrow, 9:30 a.m.' }), say('start', { time: 'Today' }), say('by', { time: 'Thu, Dec 24' })];
  assert.deepEqual(all, ['Answer by tomorrow', 'iPhone 13, by today', 'BB-7K3M, tomorrow, 9:30 a.m.', 'Today at the door', 'Answer by Thu, Dec 24']);
  for (const x of all.filter((x) => !x.startsWith('BB'))) assert.equal(textProblem(x, W), null, x);
});

test('sayer fills a phrase; an item off the list becomes the brand word for it; every result passes the check', () => {
  const say = sayer(V, 'Power washing');
  assert.equal(say('next', { item: '12 Maple Leaf Road', time: '9:30 a.m.' }), 'Power washing at 9:30 a.m.');
  assert.equal(textProblem(say('job', { ref: 'CG-10842' }), V), null);
  assert.throws(() => say('nope'));
  const t = timeWords('America/Toronto');
  for (const s of [t.clock(at(0)), t.day(at(0), NOW), t.day(at(24 * 60), NOW), t.day(at(5 * 24 * 60), NOW)]) assert.equal(textProblem(s, V), null, s);
  assert.equal(t.clock(at(0)), '10:00 a.m.');
});

test('a card is only for the next or last 8 hours, and one the phone was given before does not come back', () => {
  assert.equal(liveNow(live({ endsAt: at(9 * 60) }), NOW), false, 'a clock longer than iOS keeps a card');
  assert.equal(liveNow(live({ endsAt: null, startsAt: at(-9 * 60) }), NOW), false);
  assert.equal(liveNow(live({ endsAt: null, startsAt: at(-60) }), NOW), true);
  assert.equal(liveNow(live({ endsAt: null, startsAt: at(60) }), NOW), false, 'a timer that has not begun');
  const two = [live(), live({ id: 'b2' })];
  assert.equal(pickLive(two, NOW, [])!.id, 'a1');
  assert.equal(pickLive(two, NOW, ['visit:a1'])!.id, 'b2', 'swiped away: the next one');
  assert.equal(pickLive(two, NOW, ['visit:a1'], 'visit:a1')!.id, 'a1', 'still showing');
  assert.equal(pickLive(two, NOW, ['visit:a1', 'visit:b2']), null);
});

test('the version guard: unknown or older is no', () => {
  for (const no of [null, undefined, '', 'ios', '1.0.9', '0.9', '1']) assert.equal(atLeast(no, '1.1.0'), false, String(no));
  for (const yes of ['1.1.0', '1.1.0 ios', '1.10', '2.0.0', '1.1.1 (12)']) assert.equal(atLeast(yes, '1.1.0'), true, yes);
  assert.equal(atLeast('9.0.0', 'soon'), false);
});

test('addresses: plain paths of the site only', () => {
  for (const no of ['//evil.example.test', 'https://x.example.test', '/a?b=1', '/../x', 'account', "/a'b"]) assert.equal(pathOk(no), false, no);
  assert.equal(pathOk('/account/jobs/1f-2'), true);
});

test('widget props hold no null (a property list cannot), and the widget draws again when its clock ends', () => {
  const c = { ink: '#111111', card: '#000000', surface: '#222222', text: '#ffffff', text2: '#aaaaaa', ok: '#00ff00', warn: '#ffff00', bad: '#ff0000' };
  const look = lookOf({ name: 'Brand', light: c, dark: c }, 'brand', 'house.fill');
  const p = boardProps({ ...board, lead: { ...board.lead, until: at(30) } }, 'in', look, at(0));
  assert.ok(Object.values(p).every((x) => typeof x === 'string'));
  assert.deepEqual(boardTimeline(p, NOW).map((e) => e.date.toISOString()), [at(0), at(30), at(20 * 60)]);
  assert.equal(boardTimeline(boardProps(null, 'out', look), NOW).length, 1);
});

test('a picture is a small public file of the brand\'s own site; another address goes and its row stays', () => {
  for (const yes of ['/media/a-1.jpg', '/_next/image?url=%2Fmedia%2Fa.jpg&w=256&q=60']) assert.equal(picOk(yes), true, yes);
  for (const no of ['https://x.example.test/a.jpg', '//x.example.test/a.jpg', '/\\x.example.test', '/../a.jpg', 'a.jpg', '/a.jpg?b="', 'data:image/png;base64,AA', '']) assert.equal(picOk(no), false, no);
  const v: Vocab = { phrases: { t: 'Today' } };
  const row = (pic?: string) => ({ title: 'Today', note: '', time: '', icon: 'job' as const, tone: 'quiet' as const, path: '/a', pic });
  const b: Board = { title: 'Today', path: '/a', lead: { value: '2', label: 'Today', icon: 'job', tone: 'brand', until: null, path: '/a', pic: 'https://x.example.test/a.jpg' }, rows: [row('/media/a.jpg'), row('//x.example.test/b.jpg'), row()], nothing: '' };
  const r = safeGlance({ at: '', board: b, live: [] }, v);
  assert.equal(r.refused.length, 2); assert.equal(r.view.board!.rows.length, 3);
  assert.deepEqual(picsOf(r.view.board), ['/media/a.jpg']);
  assert.deepEqual(picsOf(null), []);
  const big = 'x'.repeat(PIC_MAX);
  assert.deepEqual(Object.keys(fitPics([['/1', big + 'x'], ['/2', big], ['/3', big], ['/4', big], ['/5', 'x']])), ['/2', '/3', '/5']);
});

test('choices: each board is checked like the first, a bad or repeated name goes, six at most; the chip is a phrase too', () => {
  const v: Vocab = { ...V, phrases: { ...V.phrases, auto: 'Automatic', late: '{n} late', list: 'List {n}' } };
  const b = (value: string, over: Partial<Board> = {}): Board => ({ ...board, lead: { ...board.lead, value }, ...over });
  const r = safeGlance({ at: at(0), live: [], board: b('1', { chip: { text: '2 late', tone: 'bad' } }), more: [{ name: 'Next visit', board: b('2', { chip: { text: 'Maria', tone: 'bad' } }) }, { name: 'Next visit', board: b('3') }, { name: 'Automatic', board: b('4') },
    { name: 'Maria', board: b('5') }, { name: 'On the way', board: b('$5') }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ name: `List ${n}`, board: b(String(n)) }))] }, v);
  assert.deepEqual(r.view.more!.map((m) => m.name), ['Next visit', 'List 1', 'List 2', 'List 3', 'List 4', 'List 5']);
  assert.equal(r.view.more![0]!.board.chip, undefined);
  assert.deepEqual(r.view.board!.chip, { text: '2 late', tone: 'bad' });
  assert.deepEqual(safeGlance({ at: '', board: null, live: [] }, v).view.more, []);
  // the widget draws again when the clock of any choice ends
  const p = boardProps(b('1'), 'in', lookOf({ name: 'B', light: C, dark: C }, 'b', 'house.fill'), '', {}, [{ name: 'Next visit', board: { ...board, lead: { ...board.lead, until: at(30) } } }]);
  assert.deepEqual(boardTimeline(p, NOW).map((e) => e.date.getTime() - NOW), [0, 30 * 60_000]);
  assert.deepEqual(picsOf(b('1', { lead: { ...board.lead, pic: '/a.jpg' } }), null, b('2', { lead: { ...board.lead, pic: '/b.jpg' } })), ['/a.jpg', '/b.jpg']);
});
const C = { ink: '#000', card: '#fff', surface: '#eee', text: '#000', text2: '#555', ok: '#070', warn: '#770', bad: '#700' };
