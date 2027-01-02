import { test } from 'node:test';
import assert from 'node:assert/strict';
import { askNext, askOrder, collectBlocks, collectPersonBlocks, heldWhy, owedLineBlocks, type AskRow, type CollectPage } from './model.ts';
import { answerDispute, collectAction, type DisputeDeps } from './server.ts';

const w = { money: (c: number) => `$${(c / 100).toFixed(2)}`, day: (d: string) => d.slice(0, 10) };
const row = (o: Partial<AskRow>): AskRow => ({ person: 'p1', name: 'Sam Example', numbers: 'KT-1', cents: 30000, asks: 1, last_ask: '2026-06-09T15:00:00Z', state: 'resting', due_at: '2026-06-12T15:00:00Z', via: 'text', promised: null, ...o });
const page = (o: Partial<CollectPage>): CollectPage => ({ admin: false, on: true, owner: 'agent', cash_on: false, disputes_on: false, max_asks: 6, asked: [], held: [], disputes: [], ...o });
const refusal = (m: string) => Object.assign(new Error(m), { code: 'P0001' });

test('no request is announced while the site owns the reminders', () => {
  assert.equal(askNext(row({}), page({}), w), 'Next request 2026-06-12.');
  assert.equal(askNext(row({}), page({ owner: 'site' }), w), 'The site sends its own reminders.');
  assert.equal(askNext(row({ state: 'promised', promised: '2026-06-20' }), page({ owner: 'site' }), w), 'They pay by 2026-06-20.');
});
test('who needs a person is first, then the largest debt', () => {
  assert.deepEqual(askOrder([row({ person: 'a', cents: 900 }), row({ person: 'b', cents: 100, state: 'no answer' }), row({ person: 'c', cents: 5000 })]).map((r) => r.person), ['b', 'c', 'a']);
});
test('the app shows the same list, the reason of a stop and a way back', () => {
  const held = [{ item: 'A2', person: 'p1', name: null, number: 'KT-2', cents: 500, why: 'a note says: do not chase', stop: { id: 7, why: 'They moved' }, gave_back: null }];
  assert.equal(heldWhy(held[0]!), 'Do not chase: They moved.');
  assert.match(JSON.stringify(collectBlocks(page({ asked: [row({})], held }), { ...w, to: (p) => `/staff/collect/${p}` })), /Not asked.*\/staff\/collect\/p1/);
  const one = JSON.stringify(collectPersonBlocks(page({ asked: [row({})], held }), 'p1', w));
  assert.match(one, /collect_stop/); assert.match(one, /"act":"collect_resume","label":"Ask again","params":\{"id":7\}/);
  assert.equal(collectPersonBlocks(page({}), 'p1', w), null);
  assert.match(JSON.stringify(collectPersonBlocks(page({ held: [{ ...held[0]!, stop: null, gave_back: 100 }] }), 'p1', w)), /"act":"collect_owed","label":"It is owed","params":\{"item":"A2","gave_back":100\}/);
  assert.match(JSON.stringify(collectBlocks(page({ disputes: [{ id: 'dp', number: 'KT-3', cents: 100, due_at: null }] }), { ...w, to: (p) => p })), /"dispute":"dp","sent":true.*"dispute":"dp","sent":false/);
});
test('a sum that cannot be explained shows no lines', () => {
  assert.deepEqual(owedLineBlocks(null, w), []);
  assert.deepEqual(owedLineBlocks([{ label: 'Still open', cents: 100, total: true }], w)[1], { t: 'kv', rows: [['Still open', '$1.00']] });
});
test('only known fields reach the database, and a refusal is shown in its own words', async () => {
  const got: unknown[] = [], d = { read: async () => page({}), act: async (p: unknown) => { got.push(p); return {}; } };
  await collectAction(d, { action: 'stop', person: 'p1', why: ' They moved ', staff: 'x' });
  assert.deepEqual(got[0], { do: 'stop', item: undefined, person: 'p1', why: 'They moved' });
  assert.equal((await collectAction(d, { action: 'switch', on: 'yes' })).ok, false);
  assert.equal(got.length, 1);
  await collectAction(d, { action: 'owed', item: 'A1', gave_back: 100 }); await collectAction(d, { action: 'dispute', dispute: 'dp', sent: false });
  assert.deepEqual(got.splice(1), [{ do: 'owed', item: 'A1', gave_back: 100 }, { do: 'dispute', dispute: 'dp', sent: false }]);
  assert.equal((await collectAction(d, { action: 'dispute', dispute: 'dp' })).ok, false);
  assert.equal((await collectAction({ ...d, act: async () => { throw refusal('Only an Admin switches this.'); } }, { action: 'switch', on: true })).error, 'Only an Admin switches this.');
  const log = console.error; console.error = () => {};
  assert.equal((await collectAction({ ...d, read: async () => { throw new Error('relation x'); } }, { action: 'read' })).error, 'That did not work. Try again.');
  console.error = log;
});
test('a dispute is claimed before it is sent, and never sent twice on a doubt', async () => {
  const calls: string[] = [];
  const d = (send: DisputeDeps['send'], claim?: Error): DisputeDeps => ({ agent: async (n) => { calls.push(n); if (claim && n === 'dispute_claim') throw claim; }, send: async (x) => { calls.push('send'); return send(x); } });
  assert.deepEqual(await answerDispute(d(async () => ({ sent: true, ref: 'e1' })), 'dp'), { ok: true, ref: 'e1' });
  assert.deepEqual(calls.splice(0), ['dispute_claim', 'send', 'dispute_sent']);
  assert.equal((await answerDispute(d(async () => ({ sent: true, ref: 'e1' }), refusal('The file is not complete: the receipt.')), 'dp')).ok, false);
  assert.deepEqual(calls.splice(0), ['dispute_claim']);
  await answerDispute(d(async () => ({ sent: false, refused: 'Too large' })), 'dp');
  assert.deepEqual(calls.splice(0), ['dispute_claim', 'send', 'dispute_failed']);
  const late = await answerDispute(d(async () => { throw new Error('timeout'); }), 'dp');
  assert.deepEqual(calls.splice(0), ['dispute_claim', 'send', 'dispute_unknown']); assert.match(late.ok ? '' : late.error, /^Nobody knows/);
  // it went out and could not be written down: unknown, with its reference, and never an error that is thrown
  const seen: unknown[] = [], broken: DisputeDeps = { agent: async (n, p) => { seen.push([n, p.ref]); if (n === 'dispute_sent') throw new Error('database away'); }, send: async () => ({ sent: true, ref: 'e9' }) };
  assert.equal((await answerDispute(broken, 'dp')).ok, false);
  assert.deepEqual(seen, [['dispute_claim', undefined], ['dispute_sent', 'e9'], ['dispute_unknown', 'e9']]);
});
