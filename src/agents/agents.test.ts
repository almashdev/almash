import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createElement } from 'react';
// @ts-expect-error -- the kit has no types for react-dom of its own
import { renderToStaticMarkup } from 'react-dom/server';
import { agentRoute, MAX_ANSWER } from './route.ts';
import { agentName, agentState, changeLines, changeRows, deskAction, knownParts, toolWords, type KnownLine } from './model.ts';

const KEY = `agk_${'a'.repeat(64)}`;
const post = (body: string, key: string | null = KEY) => new Request('https://x.test/api/agent', { method: 'POST', body, headers: key ? { authorization: `Bearer ${key}` } : {} });

test('the address passes the hash of the key, never the key, and only the listed steps', async () => {
  const seen: unknown[] = [];
  const POST = agentRoute(async (...a) => { seen.push(a); return { ok: true, item: null }; }, { 'x-schema': '1' });
  const r = await POST(post('{"op":"next","args":{"max_priority":3}}'));
  assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(r.headers.get('x-schema'), '1');
  assert.deepEqual(seen, [[createHash('sha256').update(KEY).digest('hex'), 'next', { max_priority: 3 }]]);
  assert.equal((await POST(post('{"op":"next"}', null))).status, 401);
  assert.equal((await POST(post('{"op":"next"}', 'agk_short'))).status, 401);
  assert.equal((await POST(post('{"op":"drop"}'))).status, 400);
  assert.equal((await agentRoute(async () => ({ ok: true, held: 0 }))(post('{"op":"pause_hold"}'))).status, 200);
  assert.equal((await POST(post('null'))).status, 400);
  assert.equal((await POST(post('nope'))).status, 400);
  assert.equal((await POST(post('x'.repeat(100_001)))).status, 413);
  assert.equal(seen.length, 1);
});

test('the database refusal keeps its status, a broken site says 503, a long answer is cut', async () => {
  const run = async (f: () => Promise<unknown>) => { const r = await agentRoute(f)(post('{"op":"call"}')); return [r.status, await r.json()] as const; };
  assert.deepEqual(await run(async () => ({ ok: false, status: 403, error: 'off' })), [403, { ok: false, error: 'off' }]);
  assert.equal((await run(async () => { throw new Error('secret detail'); }))[0], 503);
  const [, cut] = await run(async () => ({ ok: true, result: ['y'.repeat(50_000)] }));
  assert.equal(cut.result.length, MAX_ANSWER); assert.match(cut.cut, /Ask for less/);
});

test('a site that sends its own emails gets those of the fixed texts, after a step that can write one', async () => {
  const mail = { tool: 'chat_reply', args: { id: 'c1', text: 'We have it' }, answer: { email: 'a@example.test' } }, sent: unknown[] = [], steps: string[] = [];
  const POST = agentRoute(async (_k, op) => { steps.push(op); return op === 'held' ? { ok: true, mails: [mail, mail] } : { ok: op !== 'pause_hold' }; }, {}, async (m) => { sent.push(m); if (sent.length === 1) throw new Error('mail'); });
  const r = await POST(post('{"op":"finish"}'));
  assert.deepEqual([await r.json(), sent, steps], [{ ok: true }, [mail, mail], ['finish', 'held']]);
  await POST(post('{"op":"alive"}')); await POST(post('{"op":"pause_hold"}'));
  assert.deepEqual(steps, ['finish', 'held', 'alive', 'pause_hold']);
  assert.equal((await POST(post('{"op":"held"}'))).status, 400);
});

test('the panel form and the state words', () => {
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  assert.deepEqual(deskAction(fd({ action: 'switch', role: 'sales', on: 'true' })), { action: 'switch', p: { role: 'sales', on: true } });
  assert.deepEqual(deskAction(fd({ action: 'ask', role: 'sales', title: ' Call back ', detail: '' })), { action: 'ask', p: { role: 'sales', title: 'Call back', detail: '' } });
  assert.deepEqual(deskAction(fd({ action: 'retry', id: 'x', role: 'admin' })), { action: 'retry', p: { id: 'x' } });
  assert.deepEqual(deskAction(fd({ action: 'answer', id: 'x', note: ' Yes, on Monday ' })), { action: 'answer', p: { id: 'x', note: 'Yes, on Monday' } });
  assert.deepEqual(deskAction(fd({ action: 'person_only', id: 'x' })), { action: 'person_only', p: { id: 'x' } });
  assert.equal(deskAction(fd({ action: 'drop' })), null);
  const a = { sections: 4, passed: 4, trained: true };
  assert.equal(agentState({ enabled: true, has_key: true, academy: a }), 'On');
  assert.match(agentState({ enabled: false, has_key: false, academy: a }), /key/);
  assert.match(agentState({ enabled: false, has_key: true, academy: { ...a, passed: 1, trained: false } }), /1 of 4/);
  assert.match(agentState({ enabled: true, has_key: true, academy: { ...a, trained: false } }), /^Paused/);
});

test('five agents: a card for each, with its desks; the names are for the staff (REQ-162)', async (t) => {
  const a = { sections: 1, passed: 1, trained: true };
  const desk = (role: string, label: string, over: object = {}) => ({ role, label, enabled: true, has_key: false, preview_only: false, note: null, tools: 3, waiting: 0, academy: a, done_7d: 1, handed_back_7d: 0, failed_7d: 0, lessons: [], ...over });
  const ops = desk('ops', 'Operations', { has_key: true });
  const gordon = { ...ops, name: 'Gordon', team: 'operations', done_7d: 3, desks: [ops, desk('crew', 'Crew', { academy: { sections: 2, passed: 1, trained: false } }), desk('admin', 'Admin', { preview_only: true })] };
  const old = desk('sales', 'Sales', { has_key: true });
  assert.deepEqual(['ops', 'crew', 'sales', 'gone'].map((r) => agentName([gordon, old], r)), ['Gordon', 'Gordon, Crew desk', 'Sales', 'gone']);
  let P: typeof import('./AgentsPanel.tsx');
  try { P = await import(new URL('../../dist/agents/AgentsPanel.js', import.meta.url).href) as typeof P; } catch { t.skip('dist/ is not built'); return; }
  const html = renderToStaticMarkup(createElement(P.AgentsPanel, { act: async () => {}, d: { admin: true, roles: [gordon, old], items: [{ id: '1', number: 'AG-1', role: 'crew', source: 'inbox' as const, title: 'T', status: 'done' as const, outcome: null, created_at: '2026-12-26T01:00:00Z', finished_at: null, asked_by: null, calls: null }] } }));
  assert.equal(html.match(/data-testid="agent-/g)!.length, 2);
  assert.equal(html.match(/data-testid="desk-/g)!.length, 3, 'an agent with one desk shows no list');
  assert.equal(html.match(/value="switch"/g)!.length, 2, 'one switch for an agent, none for a desk');
  for (const w of ['<h2>Gordon</h2>', 'Gordon, Crew desk', 'Gordon (Operations)', 'In training: 1 of 2', 'Switch off Gordon', 'Switch off the Sales agent', '<span>Extra instructions</span>, Admin']) assert.ok(html.includes(w), w);
});

test('a change in plain lines, and its undo', () => {
  const when = () => 'Dec 26';
  assert.deepEqual(changeLines({ before: { status: 'new', lost_why: null, done_at: '2026-12-26T01:00:00+00:00', owner_id: null, same: 1 }, after: { status: 'no_answer', lost_why: 'price', done_at: null, owner_id: '00000000-0000-4000-8000-000000000009', same: 1 } }, when),
    ['Status: new to no answer', 'Lost why: empty to price', 'Done at: Dec 26 to empty', 'Owner: changed']);
  assert.deepEqual(changeLines({ before: null, after: null }, when), []);
  assert.equal(toolWords('lead_status'), 'Lead status');
  const did = { id: '12', at: '2026-12-26T01:00:00Z', number: 'AG-1', role: 'sales', tool: 'lead_lost', label: 'Sam', path: '/staff/leads/1', before: { status: 'new' }, after: { status: 'lost' }, why: null, undone: null };
  const rows = changeRows({ roles: [], did: [did, { ...did, why: 'Already sent' }, { ...did, undone: { at: did.at, by: null } }] });
  assert.deepEqual(rows.map((r) => [r.undo, r.end?.split(',')[0]]), [[true, undefined], [false, 'No undo: already sent.'], [false, 'Undone']]);
  assert.match(rows[0]!.meta, /^sales, Dec\.? 25/);
  assert.deepEqual(changeRows({ roles: [] }), []);
  const f = new FormData(); f.set('action', 'undo'); f.set('id', '12');
  assert.deepEqual(deskAction(f), { action: 'undo', p: { id: '12' } });
});

test('before an agent (REQ-142): the site answers through the agent\'s own tool, preview then confirm; a refusal leaves it to the agent', async () => {
  const steps: unknown[] = [];
  let refuse = false, call: unknown = { tool: 'lead_reply', body_key: 'body', kind: 'lead', args: { id: 'l1', body: 'fixed' }, reads: [{ tool: 'lead', args: { id: 'l1' } }, { tool: 'facts', args: {} }] };
  const op = async (_k: string, o: string, a: Record<string, unknown>) => { steps.push([o, a.tool, a.confirm, (a.args as { body?: string } | undefined)?.body]); return o === 'site_call' ? { ok: true, call } : { ok: true, result: { message: 'Do you do gutters?' }, ...(refuse && a.tool === 'lead_reply' ? { refused: true, message: 'Not that.' } : {}) }; };
  const first = async (m: { kind: string; record: unknown }) => ((m.record as { message: string }).message.includes('gutters') ? { reply: 'Yes, we do.', by: 'ai' as const } : null);
  const run = async (f = first as Parameters<typeof agentRoute>[3]) => (await agentRoute(op, {}, undefined, f)(post('{"op":"site_first","args":{"id":"i1"}}'))).json();
  assert.deepEqual(await run(), { ok: true, answered: true, by: 'ai' });
  assert.deepEqual(steps, [['site_call', undefined, undefined, undefined], ['call', 'lead', false, undefined], ['call', 'facts', false, undefined], ['call', 'lead_reply', false, 'Yes, we do.'], ['call', 'lead_reply', true, 'Yes, we do.']]);
  refuse = true; steps.length = 0;
  assert.match((await run()).why, /Not that/); assert.equal(steps.length, 4);
  assert.equal((await run(async () => null)).answered, false);
  assert.equal((await run(undefined)).answered, false);
  call = null; assert.equal((await run()).answered, false);
});

test('an Admin removes a learned rule; the runner may ask for the cases', async () => {
  const f = new FormData(); f.set('action', 'forget'); f.set('id', 'l1');
  assert.deepEqual(deskAction(f), { action: 'forget', p: { id: 'l1' } });
  const asked: string[] = [];
  const r = agentRoute(async (_k, o) => { asked.push(o); return { ok: true, pairs: [] }; });
  for (const o of ['lesson_pairs', 'lesson_save']) assert.equal((await r(post(JSON.stringify({ op: o, args: {} })))).status, 200);
  assert.deepEqual(asked, ['lesson_pairs', 'lesson_save']);
});

test('what we tell customers: an Admin adds, takes away and picks; the page shows what differs first', () => {
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  assert.deepEqual(deskAction(fd({ action: 'know_add', topic: ' Deposit ', ask: 'When is it back?', answer: 'Within {deposit_days} days.', website: 'yes' })), { action: 'know_add', p: { topic: 'Deposit', ask: 'When is it back?', answer: 'Within {deposit_days} days.', website: true } });
  assert.equal(deskAction(fd({ action: 'know_add', topic: 'Crew', ask: 'How many come?', answer: 'Two people.' }))?.p.website, false);
  for (const action of ['know_on', 'know_off']) assert.deepEqual(deskAction(fd({ action, id: 'k1', answer: 'x' })), { action, p: { id: 'k1' } });
  const row = (id: string, topic: string, status: KnownLine['status']): KnownLine => ({ id, topic, ask: 'A?', answer: 'B.', website: true, origin: 'staff', status, at: '2027-01-01T12:00:00Z', taught_again: 0, missed: null, instead_of: null });
  const p = knownParts({ rows: [row('1', 'A', 'active'), row('2', 'B', 'waits'), row('3', 'A', 'active'), row('4', 'B', 'off'), { ...row('5', 'B', 'active'), asks: true }], settings: [], scores: { read: 0, tone: null, useful: null, closing: null } });
  assert.deepEqual([p.differ.map((r) => r.id), p.asks.map((r) => r.id), p.topics.map(([t, r]) => [t, r.length]), p.off.map((r) => r.id)], [['2'], ['5'], [['A', 2], ['B', 1]], ['4']]);
});
test('the steps of the daily reader and the weekly test reach the database', async () => {
  const seen: string[] = [], POST = agentRoute(async (_k, op) => { seen.push(op); return { ok: true }; });
  for (const op of ['learn_cases', 'learn_save', 'quiz', 'quiz_marks']) assert.equal((await POST(post(JSON.stringify({ op })))).status, 200);
  assert.deepEqual(seen, ['learn_cases', 'learn_save', 'quiz', 'quiz_marks']);
});
