import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cardStep, createGlance, GLANCE_GAP_MS, isPicture, picFile, quickItems, quickPath, type GlanceAnswer, type GlanceCard, type GlancePhone, type LiveCard } from './glance-sync.ts';
import type { GlanceLook, Live } from '../glance/model.ts';

const T = Date.parse('2026-06-10T14:00:00Z');
const colours = { bg: '#fff', card: '#eee', text: '#000', dim: '#555', brand: '#007', good: '#070', warn: '#770', bad: '#700' };
const look: GlanceLook = { name: 'Brand', scheme: 'brand', symbol: 'house.fill', light: colours, dark: colours };
const live = (id: string, over: Partial<Live> = {}): Live => ({ kind: 'job', id, icon: 'job', title: 'Job J-1', step: 'On site', short: 'On site', startsAt: new Date(T - 60_000).toISOString(), endsAt: null, staleAt: null, path: '/jobs/1', ...over });
const answer = (l: Live[], showing: string | null = null, seen: string[] = []): GlanceAnswer => ({ view: { at: new Date(T).toISOString(), board: null, live: l }, showing, seen });

function phone(first: GlanceAnswer, over: { keeps?: boolean; token?: string | null; pictures?: (p: string[]) => Promise<Record<string, string>> } = {}) {
  let clock = T, n = 0;
  const on: Array<LiveCard & { id: string; props: unknown }> = [];
  const log: string[] = [], pics: string[] = [], cards: GlanceCard[] = [], reads: GlancePhone[] = [], tokens: Array<(e: { pushToken: string }) => void> = [];
  const state = { answer: first, keeps: over.keeps ?? true };
  let startToken: ((e: { activityPushToStartToken: string }) => void) | null = null;
  const g = createGlance({
    platform: 'ios', app: '1.1.0', look, now: () => clock,
    home: { updateTimeline: (e) => { log.push(`board ${e[0]!.props.state}`); pics.push(e[0]!.props.pics); }, updateSnapshot: () => { log.push('snapshot'); }, getTimeline: async () => (state.keeps ? [1] : []) },
    live: { getInstances: () => [...on], start: (props) => {
      const id = `a${++n}`; log.push(`start ${id}`);
      const c = { id, props: props as unknown, getId: () => id, update: async (p: unknown) => { c.props = p; log.push(`update ${id}`); }, end: async () => { log.push(`end ${id}`); on.splice(on.indexOf(c), 1); },
        getPushToken: async () => null, addPushTokenListener: (l: (e: { pushToken: string }) => void) => { tokens.push(l); return { remove() {} }; } };
      on.push(c); return c; } },
    onStartToken: (l) => { startToken = l; return { remove() {} }; },
    phone: async () => (over.token === undefined ? 'fcm-token' : over.token),
    read: async (p) => { reads.push(p); return state.answer; },
    card: async (c) => { cards.push(c); },
    pictures: over.pictures,
  });
  return { g, on, log, pics, cards, reads, tokens, state, later: (ms: number) => { clock += ms; }, start: (t: string) => startToken?.({ activityPushToStartToken: t }) };
}

test('starts one card, tells the server, then changes it in place', async () => {
  const p = phone(answer([live('1')]));
  await p.g.run(true);
  assert.deepEqual(p.log, ['board in', 'start a1']);
  assert.deepEqual(p.cards, [{ token: 'fcm-token', key: 'job:1', activity: 'a1', live: null }]);
  p.tokens[0]!({ pushToken: 'abc' });
  await p.g.run(false); // within the minute: nothing
  assert.equal(p.reads.length, 1);
  assert.deepEqual(p.cards.at(-1), { token: 'fcm-token', key: 'job:1', activity: 'a1', live: 'abc' });
  p.state.answer = answer([live('1', { step: 'Finishing' })], 'job:1', ['job:1']);
  p.later(GLANCE_GAP_MS);
  await p.g.run();
  assert.equal(p.log.at(-1), 'update a1');
});

test('a card swiped away never comes back, the next job still gets one', async () => {
  const p = phone(answer([live('1')], 'job:1', ['job:1'])); // the server knows of a card, the phone has none
  await p.g.run(true);
  assert.deepEqual(p.cards, [{ token: 'fcm-token', over: 'swiped' }]);
  assert.equal(p.on.length, 0);
  p.state.answer = answer([live('1'), live('2')], null, ['job:1']);
  await p.g.run(true);
  assert.equal(p.log.at(-1), 'start a1');
  assert.deepEqual(p.cards.at(-1), { token: 'fcm-token', key: 'job:2', activity: 'a1', live: null });
});

test('with no Firebase token a swiped card stays away while the app runs', async () => {
  const p = phone(answer([live('1')]), { token: null });
  await p.g.run(true); p.on.length = 0;
  await p.g.run(true); await p.g.run(true);
  assert.equal(p.log.filter((x) => x.startsWith('start')).length, 1);
});

test('nothing in progress ends the card; signing out ends it and the widget says so', async () => {
  const p = phone(answer([live('1')]));
  await p.g.run(true);
  p.state.answer = answer([], 'job:1', ['job:1']); await p.g.run(true);
  assert.equal(p.log.at(-1), 'end a1');
  assert.deepEqual(p.cards.at(-1), { token: 'fcm-token', over: 'done' });
  p.state.answer = answer([live('2')], null, ['job:1']); await p.g.run(true);
  p.state.answer = 'out'; await p.g.run(true);
  assert.deepEqual(p.log.slice(-2), ['board out', 'end a2']);
});

test('a phone that does not keep the drawing code gets no card, and the server hears it', async () => {
  const p = phone(answer([live('1')]), { keeps: false });
  await p.g.run(true);
  assert.equal(p.on.length, 0);
  assert.equal(p.reads.at(-1)!.draws, false);
});

test('an answer that did not come leaves everything as it is', async () => {
  const p = phone(answer([live('1')]));
  await p.g.run(true); p.state.answer = null; await p.g.run(true);
  assert.equal(p.on.length, 1);
  assert.deepEqual(p.log, ['board in', 'start a1']);
});

test('the start token goes to the server as soon as Apple gives it', async () => {
  const p = phone(answer([])); p.g.listen();
  await p.g.run(true); p.start('feed'); await p.g.run(false);
  assert.equal(p.reads.at(-1)!.start, 'feed');
});

test('a running card moves on to the next job', () => {
  const s = cardStep({ running: 1, showing: 'job:1', seen: ['job:1'], live: [live('2')], now: T });
  assert.equal(s.do, 'update'); assert.equal(s.card!.id, '2');
});

test('quick actions: four at most, for the first role with a list, and only a page of the app opens', () => {
  const a = (id: string) => ({ id, title: id, symbol: 'house', path: `/${id}` });
  const by = [['crew', ['1', '2', '3', '4', '5'].map(a)], ['public', [a('quote')]]] as const;
  assert.equal(quickItems(by, ['client', 'crew'], 'ios').length, 4);
  assert.deepEqual(quickItems(by, [], 'android'), [{ id: 'quote', title: 'quote', subtitle: null, icon: null, params: { path: '/quote' } }]);
  assert.equal(quickPath({ params: { path: '/quote' } }), '/quote');
  for (const path of ['//evil.test', '/\\evil.test']) assert.equal(quickPath({ params: { path } }), null);
  assert.equal(quickPath(null), null);
});

test('the pictures go with the board; one that fails leaves the board, and signing out forgets them', async () => {
  const asked: string[][] = [];
  const row = { title: 'Job J-1', note: '', time: '', icon: 'job' as const, tone: 'quiet' as const, path: '/jobs/1', pic: '/media/a.jpg' };
  const view = answer([]) as Exclude<GlanceAnswer, 'out' | null>;
  view.view.board = { title: 'Today', path: '/', lead: { value: '1', label: 'Job J-1', icon: 'job', tone: 'brand', until: null, path: '/jobs/1' }, rows: [row], nothing: '' };
  let fail = false;
  const p = phone(view, { pictures: async (x) => { asked.push(x); if (fail) throw new Error('offline'); return Object.fromEntries(x.map((k) => [k, 'data:x'])); } });
  await p.g.run(true); fail = true; await p.g.run(true); fail = false;
  p.state.answer = 'out'; await p.g.run(true);
  assert.deepEqual(p.pics, ['{"/media/a.jpg":"data:x"}', '{}', '{}']);
  assert.deepEqual(asked, [['/media/a.jpg'], ['/media/a.jpg'], []]);
});

test('a file is named by its address, and a web page is no picture', () => {
  assert.notEqual(picFile('/media/a.jpg'), picFile('/media/b.jpg'));
  assert.match(picFile('/_next/image?url=%2Fmedia%2Fa.jpg&w=256'), /^glance-[a-z0-9]+-\d+\.img$/);
  const b64 = (...x: number[]) => Buffer.from([...x, 0, 0, 0, 0]).toString('base64');
  for (const yes of [b64(0xff, 0xd8, 0xff, 0xe0), b64(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), b64(0x52, 0x49, 0x46, 0x46)]) assert.equal(isPicture(yes), true);
  for (const no of ['', Buffer.from('<!DOCTYPE html>').toString('base64')]) assert.equal(isPicture(no), false);
});

test('Edit Widget lists the person\'s own choices, and only Automatic once signed out', async () => {
  const lists: string[][] = [], more: string[] = [];
  let a: GlanceAnswer = answer([]);
  const board = { title: 'Late', path: '/late', lead: { value: '4', label: 'Late', icon: 'job' as const, tone: 'bad' as const, until: null, path: '/late' }, rows: [], nothing: '' };
  if (a && a !== 'out') a.view.more = [{ name: 'Late jobs', board }];
  const g = createGlance({ platform: 'ios', app: '1.1.0', look, live: null, phone: async () => null, read: async () => a, card: async () => undefined,
    home: { updateTimeline: (e) => { more.push(e[0]!.props.more); }, updateSnapshot: () => undefined, getTimeline: async () => [1], setConfigurationParameterEnum: (n, o) => { assert.equal(n, 'show'); lists.push(o!.map((x) => x.value)); } } });
  await g.run(true); a = 'out'; await g.run(true);
  assert.deepEqual(lists, [['Automatic', 'Late jobs'], ['Automatic']]);
  assert.equal(JSON.parse(more[0]!)[0].name, 'Late jobs'); assert.equal(more[1], '[]');
});
