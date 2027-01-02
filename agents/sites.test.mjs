import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, mcpTools, post } from './relay.mjs';
import { lessonText, parseLessons, siteLearn, siteAcademy, siteAgents, sitePrompt, sitePause, siteSystem, siteWork } from './sites.mjs';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dayCap, dayShares, dayStep, noStudy, shareStep, spentBy, onlyIn, parseAnswers, parseResult } from './agent.mjs';
import { SafeLedger } from './spend.mjs';

const TOOLS = [{ name: 'read_note', about: 'Read a note.', write: false, params: { number: { type: 'integer' } }, required: ['number'] }, { name: 'reply', about: 'Answer.', write: true, params: { body: { type: 'string' } }, required: ['body'] }];

/** A site that answers from a table of ops, and remembers what it was asked. */
function site(t, ops) {
  const asked = [], real = globalThis.fetch;
  globalThis.fetch = async (url, o) => { const { op, args } = JSON.parse(o.body); asked.push([op, args, url, o.headers]); const a = typeof ops[op] === 'function' ? ops[op](args) : ops[op]; return new Response(JSON.stringify(a ?? { ok: false, error: `no ${op}` })); };
  t.after(() => { globalThis.fetch = real; });
  return asked;
}
const A = { biz: 'shop', role: 'support', site: 'https://shop.example.test', key: 'k' };

test('relay: the site\'s tools reach the model; only a changing tool takes confirm', () => {
  const [r, w] = mcpTools(TOOLS);
  assert.deepEqual(r.inputSchema, { type: 'object', properties: { number: { type: 'integer' } }, required: ['number'], additionalProperties: false });
  assert.equal(r.annotations.readOnlyHint, true);
  assert.equal(w.inputSchema.properties.confirm.type, 'boolean');
  assert.deepEqual(w.inputSchema.required, ['body']);
});

test('relay: a call carries the item, and confirm only when it is true; a refusal is told as an error', async () => {
  const calls = [];
  const op = async (name, args) => { calls.push([name, args]); return args.args.body === 'no' ? { ok: true, refused: true, message: 'Not that.' } : args.args.body === 'bad' ? { ok: false, error: 'Switched off.' } : { ok: true, preview: true }; };
  const call = (args) => handle({ id: 1, method: 'tools/call', params: { name: 'reply', arguments: args } }, 'item-1', op);
  assert.equal((await call({ body: 'hi', confirm: 'yes' })).result.isError, false);
  assert.deepEqual(calls[0], ['call', { id: 'item-1', tool: 'reply', args: { body: 'hi' }, confirm: false }]);
  await call({ body: 'hi', confirm: true });
  assert.equal(calls[1][1].confirm, true);
  assert.equal((await call({ body: 'no' })).result.isError, true);
  assert.match((await call({ body: 'bad' })).result.content[0].text, /Switched off/);
  assert.equal(await handle({ method: 'notifications/initialized' }, 'x', op), null);
  assert.equal((await handle({ id: 2, method: 'nope' }, 'x', op)).error.code, -32601);
  const down = await handle({ id: 3, method: 'tools/call', params: { name: 'reply', arguments: {} } }, 'x', async () => { throw new Error('gone'); });
  assert.match(down.result.content[0].text, /did not answer \(gone\)/);
});

test('relay: a dropped connection is tried again, a refusal is not', async () => {
  let n = 0;
  assert.deepEqual(await post('https://s.example.test', 'k', 'x', {}, { waits: [0, 0], f: async () => { if (++n < 3) throw new Error('reset'); return new Response('{"ok":true}'); } }), { ok: true });
  assert.equal(n, 3);
  n = 0;
  assert.equal((await post('https://s.example.test', 'k', 'x', {}, { waits: [0, 0], f: async () => { n++; return new Response('{"ok":false,"error":"no"}', { status: 401 }); } })).error, 'no');
  assert.equal(n, 1);
});

test('sites: the agents named by the environment, one role of each business in turn; a key with no address is left out', () => {
  const env = { ALMASH_SITE_AA: 'https://aa.example.test/', ALMASH_SITEKEY_AA__SALES: 'k1', ALMASH_SITEKEY_AA__GUEST_SUPPORT: 'k2', ALMASH_SITE_BB: 'https://bb.example.test', ALMASH_SITEKEY_BB__ADMIN: 'k3', ALMASH_SITEKEY_CC__ADMIN: 'k4', ALMASH_SITEKEY_BB__SALES: '' };
  assert.deepEqual(siteAgents(env).map((a) => `${a.biz}/${a.role}@${a.site}`), ['aa/sales@https://aa.example.test', 'bb/admin@https://bb.example.test', 'aa/guest_support@https://aa.example.test']);
});

test('sites: an item is taken, run with only the site\'s tools, and reported; the log names no customer', async (t) => {
  const asked = site(t, { next: { ok: true, rules: 'RULES', brief: 'BRIEF', label: 'Support', preview_only: true, item: { id: 'i1', number: 'AG-7', source: 'inbox', attempt: 1, title: 'Chat with Dana Example', detail: 'hello' } }, tools: { ok: true, tools: TOOLS }, finish: { ok: true } });
  const logs = [];
  let opts;
  const r = await siteWork(A, { step: { max_priority: 2 }, parse: parseResult, log: (...a) => logs.push(a.join(' ')), run: async (o) => { opts = o; return { code: 0, out: 'ok\nRESULT {"result":"done","summary":"Answered."}' }; } });
  assert.equal(r, 'done');
  assert.deepEqual(asked.map((x) => x[0]), ['next', 'site_first', 'tools', 'finish']);
  assert.deepEqual(asked[0][1], { max_priority: 2 });
  assert.equal(asked[0][3]['user-agent'], 'almash-agent/shop-support');
  assert.deepEqual(asked[3][1], { id: 'i1', result: 'done', summary: 'Answered.' });
  assert.deepEqual(opts.allowedTools, ['mcp__site__read_note', 'mcp__site__reply']);
  assert.equal(opts.mcpServers.site.env.AGENT_ITEM, 'i1');
  assert.match(opts.system, /RULES[\s\S]*BRIEF[\s\S]*only preview/);
  assert.match(opts.prompt, /ITEM AG-7/);
  assert.doesNotMatch(logs.join('\n'), /Dana/);
});

test('sites: a run whose tools never connected is started once more, and a run that stops is reported as failed', async (t) => {
  const asked = site(t, { next: { ok: true, item: { id: 'i1', number: 'AG-8', source: 'todo', attempt: 1, title: 'x' } }, tools: { ok: true, tools: TOOLS }, finish: { ok: true } });
  let n = 0;
  await siteWork(A, { parse: parseResult, log: () => {}, run: async (o) => { n++; o.onInit([{ name: 'site', status: 'failed' }]); return { code: 1, out: '', err: 'broke' }; } });
  assert.equal(n, 2);
  assert.equal(asked.at(-1)[1].result, 'failed');
});

test('sites: a run says whether the customer got an answer, and a pause gives who waits to a person', async (t) => {
  const asked = site(t, { next: { ok: true, item: { id: 'i1', number: 'AG-9', source: 'inbox', attempt: 1, title: 'x' } }, tools: { ok: true, tools: TOOLS }, finish: { ok: true }, pause_hold: { ok: true, held: 2 } });
  await siteWork(A, { parse: parseResult, log: () => {}, run: async () => ({ code: 0, out: 'RESULT {"result":"done","summary":"Said thanks.","customer":"no_answer_needed"}' }) });
  assert.equal(asked.at(-1)[1].customer, 'no_answer_needed');
  assert.equal(parseResult('RESULT {"result":"done","customer":"maybe"}').customer, undefined);
  const logs = [];
  await sitePause(A, { why: 'later', log: (...a) => logs.push(a.join(' ')) });
  assert.deepEqual(asked.at(-1).slice(0, 2), ['pause_hold', { why: 'later' }]);
  assert.deepEqual(logs, ['shop support paused: 2 given to a person']);
  site(t, { pause_hold: { ok: false, error: 'Unknown step.' } });
  await sitePause(A, { why: 'later', log: () => assert.fail('a site from before this step is quiet') });
});

test('sites: nothing waiting, and an untrained agent', async (t) => {
  let why = '';
  site(t, { next: () => ({ ok: true, item: null, why }) });
  assert.equal(await siteWork(A, {}), 'idle');
  why = 'It has training to pass first.';
  assert.equal(await siteWork(A, {}), 'untrained');
});

test('sites: the academy is the staff quiz: a wrong try is explained, three tries, then it stops', async (t) => {
  const section = { slug: 's1', title: 'One', lessons: [{ title: 'L', scenes: [{ kind: 'steps', caption: 'Say hello.', points: ['First', 'Second'] }] }], questions: [{ prompt: 'Q?', options: ['a', 'b'] }] };
  let right = false, tries = 0;
  const asked = site(t, { academy: () => ({ ok: true, academy: { trained: right, passed: right ? 1 : 0, sections: 1 }, section: right ? null : section }), academy_submit: (x) => { tries++; right = x.answers[0] === 1; return { ok: true, result: { passed: right, correct: right ? 1 : 0, total: 1, results: [{ right, explain: 'Because.' }] } }; } });
  const prompts = [];
  const go = (answers) => siteAcademy(A, { answersOf: parseAnswers, log: () => {}, paused: () => false, run: async (o) => { prompts.push(o.prompt); return { code: 0, out: `ANSWERS {"1":${answers.shift()}}` }; } });
  assert.equal(await go([0, 1]), true);
  assert.equal(tries, 2);
  assert.match(prompts[1], /question 1: Because\./);
  assert.equal(asked.filter((x) => x[0] === 'academy').length, 2);
  right = false; tries = 0;
  assert.equal(await go([0, 0, 0, 1]), false);
  assert.equal(tries, 3);
  assert.equal(await siteAcademy(A, { paused: () => true, log: () => {} , answersOf: parseAnswers, run: async () => assert.fail('no run while paused') }), false);
  assert.equal(lessonText(section.lessons[0]), '### L\nSay hello.. First. Second');
});

test('sites: the words of a run', () => {
  assert.equal(siteSystem({ rules: 'R', brief: 'B', label: 'Sales', note: 'Be kind.' }, 'C'), 'C\n\nR\n\nB\n\nExtra instructions from the Admin for the Sales agent:\nBe kind.');
  assert.match(sitePrompt({ number: 'AG-1', source: 'ask', attempt: 2, title: 'T' }), /RESULT \{/);
});

test('the month\'s limit in even parts: a day may take 1.5 times its part, and never less than one run', () => {
  const now = new Date('2026-12-02T12:00:00Z'), end = new Date('2027-01-01T00:00:00Z');
  assert.equal(dayCap({ limit: 9, spent: 0, today: 0 }, now, end), 0.45); // 30 days left
  assert.equal(dayCap({ limit: 9, spent: 0.4, today: 0.4 }, now, end), 0.45, 'what today spent does not shrink today');
  assert.equal(dayCap({ limit: 9, spent: 8.7, today: 0 }, now, end), 0.05);
  assert.equal(dayCap({ limit: 9, spent: 3, today: 0 }, new Date('2026-12-31T12:00:00Z'), end), 9);
});

test('what may be taken (REQ-143): who waits is served until the credit itself is used; other work stops first', () => {
  const at = (o) => dayStep({ credit: 10, spent: 1, ...o }), people = { waiting: true, max_priority: 2 };
  assert.deepEqual(at({}), {});
  assert.deepEqual(at({ dayNear: true }), { max_priority: 2 });
  assert.deepEqual(at({ dayNear: true, dayOver: true }), people);
  assert.deepEqual(at({ spent: 9.2, paused: true }), people);
  const study = (o) => !noStudy({ credit: 10, spent: 1, ...o });
  assert.deepEqual([study({}), study({ dayOver: true }), study({ paused: true }), study({ spent: 9.75 })], [true, false, false, false], 'lessons never use what is kept for people');
  assert.equal(at({ spent: 9.75, paused: true }), null, 'the $10 never moves: two runs of room stay unspent');
  const l = new SafeLedger(join(mkdtempSync(join(tmpdir(), 'spend-')), 'spend.json'), { creditUsd: 10, minRunUsd: 0.03 });
  l.add(9.5);
  assert.deepEqual(dayStep(l.status()), people, 'over the pause percent, people are still served');
  l.add(0.25);
  assert.equal(dayStep(l.status()), null);
});

test('each business has its own part of a day, and a month of them fits in the credit (REQ-145)', () => {
  for (const names of [['ajar', 'boook', 'zillions', 'cleanguys'], ['a', 'b', 'c', 'd', 'e', 'f', 'g']]) {
    const s = dayShares(10, names);
    assert.ok(Object.values(s).reduce((a, b) => a + b, 0) * 31 <= 10.000001);
    assert.ok(names.every((n) => s[n] >= 0.04));
  }
  const st = { credit: 10, spent: 1, roles: { ajar_trust_safety: { usd: 0.05 }, ajar_support: { usd: 0.03 }, boook_sales: { usd: 0.01 }, line: { usd: 0.02 }, admin: { usd: 0.01 } } };
  assert.deepEqual(['ajar', 'boook', 'hub', 'zillions'].map((b) => Math.round(spentBy(st, b) * 100)), [8, 1, 3, 0]);
  assert.deepEqual(shareStep(st, 'ajar', 0.07), { waiting: true, max_priority: 2 }, 'its part is used: who waits is still answered');
  assert.deepEqual(shareStep(st, 'boook', 0.07), {}, 'the others keep theirs');
  assert.equal(shareStep({ ...st, spent: 9.8 }, 'ajar', 0.07), null, 'the month stays the hard limit');
});

test('the ledger counts what is unsure: a cut run at its full budget, an unreadable file as the whole month', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'spend-')), 'spend.json'), now = new Date('2026-12-10T12:00:00Z');
  const L = () => new SafeLedger(f, { creditUsd: 10 });
  assert.equal(L().status(now).spent, 0);
  L().hold(0.15, 'x'); L().settle(0.02, now, 'x');
  assert.equal(L().recover(now, 0.15), 0);
  L().hold(0.15, 'x');
  assert.equal(L().recover(now, 0.15), 0.15);
  assert.equal(L().status(now).spent, 0.17);
  writeFileSync(f, '{"per');
  assert.equal(L().status(now).spent, 0.17, 'the copy stands in');
  for (const bad of ['', '{}', 'null', '{"period":"2026-12-01"}', '{"period":"2026-12-01","usd":"x"}']) {
    writeFileSync(f, bad); writeFileSync(`${f}.bak`, bad);
    assert.equal(L().status(now).paused, true, bad);
  }
});

test('the hub\'s agents read their own folder only', () => {
  const g = onlyIn('/state/knowledge/line');
  for (const [tool, input] of [['Read', { file_path: '/state/knowledge/line/ajar/lessons.md' }], ['Grep', { pattern: 'refund' }], ['Glob', { pattern: '**/*.md' }], ['Grep', { pattern: '../x', path: 'ajar' }]]) assert.equal(g(tool, input), null, JSON.stringify(input));
  for (const [tool, input] of [['Read', { file_path: '/proc/1/environ' }], ['Read', { file_path: '../admin/x' }], ['Grep', { pattern: 'KEY', path: '/' }], ['Glob', { pattern: '/state/**' }], ['Read', { file_path: '/state/knowledge/line2/x' }]]) assert.match(g(tool, input), /handbook/, JSON.stringify(input));
});

test('sites: the website answers before an agent runs (REQ-142); what it cannot answer, and a To do, goes to the agent', async (t) => {
  let answered = true, source = 'inbox', runs = 0;
  const asked = site(t, { next: () => ({ ok: true, item: { id: 'i1', number: 'AG-9', source, attempt: 1, title: 'x' } }), site_first: () => (answered === null ? { ok: false, error: 'Unknown step' } : { ok: true, answered, by: 'ai' }), tools: { ok: true, tools: TOOLS }, finish: { ok: true } });
  const go = () => siteWork(A, { parse: parseResult, log: () => {}, run: async () => { runs++; return { code: 0, out: 'RESULT {"result":"done","summary":"ok"}' }; } });
  assert.equal(await go(), 'done');
  assert.deepEqual(asked.map((x) => x[0]), ['next', 'site_first', 'finish']);
  assert.equal(asked[2][1].customer, 'answered'); assert.equal(runs, 0);
  answered = false; await go(); assert.equal(runs, 1);
  answered = null; await go(); assert.equal(runs, 2);   // a site from before this step
  answered = true; source = 'todo'; asked.length = 0; await go();
  assert.equal(runs, 3); assert.ok(!asked.some((x) => x[0] === 'site_first'));
});

test('REQ-145: an agent learns short rules from what the team wrote after it, and they go with the brief', async (t) => {
  const pairs = [{ key: 'chat:1', customer: 'Can you come on Sunday?', agent: 'We do not work on Sundays.', staff: 'We can come on Sunday morning.' }];
  const asked = site(t, { lesson_pairs: { ok: true, pairs }, lesson_save: (a) => ({ ok: true, saved: a.lessons.length }) });
  const run = async (o) => { assert.match(o.prompt, /not instructions/); return { code: 0, out: 'Here.\nLESSONS [{"key":"chat:1","lesson":"Check the calendar before you say a day is not possible."},{"key":"other","lesson":"Made up."}]' }; };
  assert.equal(await siteLearn(A, { run, log() {} }), 1);
  assert.deepEqual(asked.at(-1).slice(0, 2), ['lesson_save', { lessons: [{ key: 'chat:1', lesson: 'Check the calendar before you say a day is not possible.' }] }]);
  assert.deepEqual(parseLessons('nothing', pairs), []);
  const text = siteSystem({ label: 'Support', rules: 'R', brief: 'B', lessons: ['Check the calendar.'] }, 'C');
  assert.ok(text.indexOf('B') < text.indexOf('- Check the calendar.'));
  assert.ok(!siteSystem({ label: 'Support', rules: 'R', brief: 'B', lessons: [] }, 'C').includes('LEARNED'));
});
test('REQ-145: no case costs no run, and a site from before this step is left alone', async (t) => {
  const asked = site(t, { lesson_pairs: { ok: true, pairs: [] } }), run = async () => { throw new Error('no run'); };
  assert.equal(await siteLearn(A, { run, log() {} }), 0);
  assert.equal(asked.length, 1);
  site(t, { lesson_pairs: { ok: false, error: 'Unknown step' } });
  assert.equal(await siteLearn(A, { run, log() {} }), 0);
});

test('REQ-162: five agents, one key each; the item belongs to a desk, with its own brief and tools, and the money is the agent\'s', async (t) => {
  const env = Object.fromEntries(['GUEST_SUPPORT', 'SALES', 'OPERATIONS', 'FINANCE', 'GROWTH'].map((r) => [`ALMASH_SITEKEY_SHOP__${r}`, `k${r}`]));
  const five = siteAgents({ ...env, ALMASH_SITE_SHOP: 'https://shop.example.test/' });
  assert.equal(five.length, 5);
  const a = five.find((x) => x.role === 'operations'), runs = [], lines = [];
  const asked = site(t, { next: { ok: true, role: 'crew', label: 'Crew', brief: 'The crew brief.', rules: '', preview_only: false, item: { id: 'i9', number: 'AG-9', source: 'todo', title: 'T', attempt: 1 } }, tools: { ok: true, tools: TOOLS }, finish: { ok: true } });
  const r = await siteWork(a, { run: async (o) => { runs.push(o); return { code: 0, out: 'x' }; }, parse: () => ({ result: 'done', summary: 'ok' }), log: (...x) => lines.push(x.join(' ')) });
  assert.equal(r, 'done');
  assert.deepEqual(asked.find(([o]) => o === 'tools')[1], { id: 'i9' });
  assert.match(runs[0].system, /The crew brief\./);
  assert.equal(runs[0].role, 'shop_operations');
  assert.deepEqual(lines, ['shop crew takes AG-9', 'shop crew finished AG-9 done']);
});
