import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { BrandChat } from './agent.ts';
import { askedIn, codeThenAi, groundError, numbered, siteAnswer, siteFacts, type SiteAi } from './site-ai.ts';
import { visitorAction, type ChatDb } from './server.ts';

const FACTS = 'Visit price: from $120.00. We bring our own water and ladders. Booking closes 2 days before the visit. We work in the rain, but not in a storm. Read more at https://example.test/care';
const b: BrandChat = {
  brand: 'ExampleCo', about: 'a cleaning company.', facts: () => FACTS, allowed: () => ({ cents: [12000], percents: [] }),
  faqs: [{ topic: 'hours', test: /\bhours\b/, reply: () => 'We are open 9 to 5.' }], tools: {},
  lead: async () => ({ ok: true, reference: 'R-1' })
};
type J = Record<string, unknown>;
/** An answer call gets `j`, a check gets `proven`. */
const ai = (j: J | string, o: { proven?: boolean; refuse?: string | null; wait?: number; ms?: number } = {}) => {
  const seen: string[] = [];
  const s: SiteAi = {
    timeoutMs: o.ms, refuse: async () => o.refuse ?? null,
    ask: async (c) => { seen.push(c.user); if (o.wait) await new Promise((ok) => setTimeout(ok, o.wait)); return { ok: true, content: typeof j === 'string' ? j : JSON.stringify(/^FACTS/.test(c.user) ? j : { proven: o.proven ?? true }), promptTokens: 5, outputTokens: 2, model: 'stub' }; }
  };
  return Object.assign(s, { seen });
};
const good = { sure: true, facts: [2], answer: 'Yes, we bring our own water and ladders.' };
const ask = 'Is a ladder of mine used by the crew';
const turn = (text: string) => ({ history: [], text, email: 'v@example.test' });

test('the order: code answers first, the AI only what no rule understood', async () => {
  const a = ai(good);
  assert.equal((await codeThenAi(b, a, turn('what are your hours'))).model, 'faq');
  assert.match((await codeThenAi(b, a, turn('hello'))).reply!, /Hello/);
  assert.equal(a.seen.length, 0);
  const r = await codeThenAi(b, a, turn(ask));
  assert.equal(r.reply, good.answer); assert.equal(r.model, 'site-ai:stub'); assert.equal(r.meta.site_ai, 'answered'); assert.deepEqual(r.usage, { inputTokens: 10, outputTokens: 4 });
});
test('a person, a complaint, their own case and "that is not what I asked" never reach the AI', async () => {
  const a = ai(good);
  for (const t of ['I want to talk to a person', 'You broke my window', 'I want a refund now', 'Where is my crew today', 'That did not answer my question at all']) assert.ok((await codeThenAi(b, a, turn(t))).handoff, t);
  assert.equal(a.seen.length, 0);
});
test('a question with a word of a request is answered, or goes to an agent; only a real request asks for the name', async () => {
  const loose = 'Do I need to leave a ladder out for the crew?';
  assert.equal((await codeThenAi(b, ai(good), turn(loose))).reply, good.answer);
  assert.equal((await codeThenAi(b, ai({ sure: false }), turn(loose))).handoff?.reason, 'no rule matched the question');
  assert.equal((await codeThenAi(b, null, turn(loose))).handoff?.reason, 'no rule matched the question');
  for (const t of ['Will I need to sign up before I see the crew?', 'I want to know, do your people carry a ladder?', 'If I need a ladder, do you bring one?', 'Do I need a ladder?', 'Do I have to book the crew lunch?']) assert.equal((await codeThenAi(b, ai({ sure: false }), turn(t))).handoff?.reason, 'no rule matched the question', t);
  assert.ok((await codeThenAi(b, null, turn('Am I able to reach the crew by phone before a booking?'))).handoff);
  const a = ai(good);
  for (const t of ['Can I get a quote for my ladder?', 'I need a quote', 'Can we book it for Monday?', 'Could someone give me a quote?', 'Is it possible to book Monday?', 'I need gutter cleaning, is Friday ok?', 'Looking for window cleaning. Do you do Oakville?', 'Hi, I need help moving, are you available Saturday?', 'Interested in gutters, is Friday ok?']) assert.match((await codeThenAi(b, a, turn(t))).reply!, /full name/, t);
  assert.equal(a.seen.length, 0);
});
test('no AI, an unsure, slow, broken or refused AI: the chat moves on as before', async () => {
  const why = async (a: SiteAi | null) => { const r = await codeThenAi(b, a, turn(ask)); assert.equal(r.reply, undefined); assert.equal(r.handoff?.reason, 'no rule matched the question'); assert.equal(r.ok, true); return r.meta.site_ai; };
  assert.equal(await why(null), undefined);
  assert.match((await why(ai({ ...good, sure: false })))!, /facts do not answer/);
  assert.match((await why(ai('no json')))!, /facts do not answer/);
  assert.match((await why(ai(good, { proven: false })))!, /do not prove/);
  assert.match((await why(ai(good, { refuse: 'Only a person gives money' })))!, /money and promise check/);
  assert.match((await why(ai(good, { wait: 60, ms: 20 })))!, /too slow/);
  assert.match((await why({ ask: async () => { throw new Error('down'); }, refuse: async () => null }))!, /down/);
  assert.match((await why({ ask: async () => ({ ok: false, reason: 'unavailable', message: 'paused' }), refuse: async () => null }))!, /paused/);
});
test('the answer says only what its quotes say', () => {
  const q = ['We bring our own water and ladders.'], e = (answer: string, quotes = q) => groundError(FACTS, answer, quotes, ask);
  assert.equal(e('Yes, we bring our own water and ladders.'), null);
  assert.match(e('Yes, we bring ladders.', [])!, /no quote/);
  assert.match(e('Yes, we bring ladders.', ['We always bring three ladders.'])!, /not in the facts/);
  assert.match(e('Yes, we bring 3 ladders.')!, /number/);
  assert.match(e('Yes, we bring three ladders.')!, /number/);
  assert.match(e('We bring ladders and water for free.')!, /free/);
  assert.match(e('We bring ladders. See https://other.test/x')!, /link/);
  assert.match(e('We bring ladders. Write to a@example.test')!, /contact|link/);
  assert.match(e('We bring ladders and our team will get back to you.')!, /no answer/);
  assert.match(e('Insurance covers every broken window during winter storms.')!, /words/);
  assert.equal(groundError(FACTS, 'Booking closes 2 days before the visit.', ['Booking closes 2 days before the visit.'], ask), null);
});
test('an amount, a discount and a promise are refused although the model is sure', async () => {
  for (const answer of ['We bring our own ladders for $90.', 'We bring our own ladders with a discount.', 'We guarantee our own water and ladders.']) assert.ok(!(await codeThenAi(b, ai({ ...good, answer }), turn(ask))).reply, answer);
  // an amount of ours that these quotes do not name
  assert.ok(!(await codeThenAi(b, ai({ ...good, answer: 'We bring our own water and ladders from $120.00.' }), turn(ask))).reply);
});
test('facts are numbered one sentence at a time, with the question they answer; a refused answer gets one more try', async () => {
  assert.deepEqual(numbered('Q: Are pets free? A: No. A pet is $20 a stay.\nWe work in Toronto.'), [{ text: 'No.', about: 'Are pets free?' }, { text: 'A pet is $20 a stay.', about: 'Are pets free?' }, { text: 'We work in Toronto.', about: '' }]);
  // the question of an FAQ line lends words, never something free
  assert.match(groundError('Q: Are pets free? A: The size of the pet decides.', 'Pets are free, the size decides.', ['The size of the pet decides.'], 'Is my dog free', 'Are pets free?')!, /free/);
  const a = ai(good), first = a.ask; let n = 0;
  a.ask = async (c, ms) => (n++ ? first(c, ms) : { ok: true, content: JSON.stringify({ ...good, answer: 'Yes, 14 ladders.' }), promptTokens: 5, outputTokens: 2, model: 'stub' });
  assert.equal((await codeThenAi(b, a, turn(ask))).reply, good.answer);
  assert.match(a.seen[0]!, /YOUR LAST ANSWER was refused: "Yes, 14 ladders\."/);
  for (const facts of [[], [99], ['x']]) assert.ok((await codeThenAi(b, ai({ ...good, facts }), turn(ask))).handoff);
});
test('the facts hold each FAQ answer once', () => {
  assert.match(siteFacts(b, turn('x')), /We are open 9 to 5/);
  const twice = siteFacts({ ...b, facts: () => 'Q: hours A: We are open 9 to 5.' }, turn('x'));
  assert.equal(twice.match(/9 to 5/g)!.length, 1);
});
test('a message outside the chat: code, then the AI, else null', async () => {
  assert.deepEqual(await siteAnswer(b, ai(good), { text: 'What are your hours?' }), { by: 'code', reply: 'We are open 9 to 5.', topic: 'hours' });
  assert.equal((await siteAnswer(b, ai(good), { text: ask }))?.by, 'ai');
  assert.equal(await siteAnswer(b, null, { text: ask }), null);
  assert.equal(await siteAnswer(b, ai(good), { text: 'Where is my crew today' }), null);
});
test('what the person wrote, read from an agent\'s record', () => {
  const at = (n: number) => `2026-12-26T10:0${n}:00Z`;
  assert.equal(askedIn({ name: 'Dana', message: 'Do you do gutters?', notes: [{ at: at(1), body: 'a staff note' }] }), 'Do you do gutters?');
  assert.equal(askedIn({ lead: { message: 'Hello there' } }), 'Hello there');
  // newest first or oldest first, only what came after our last answer
  assert.equal(askedIn({ messages: [{ at: at(3), from: 'client', body: 'B' }, { at: at(2), from: 'client', body: 'A' }, { at: at(1), from: 'staff', body: 'ours' }] }), 'A\nB');
  assert.equal(askedIn({ message: 'old words', thread: [{ at: at(1), direction: 'in', body: 'Q' }, { at: at(2), direction: 'out', body: 'R' }] }), null);
  assert.equal(askedIn({ messages: [{ at: at(1), from: 'the office', message: 'x' }, { at: at(2), from: 'the crew', message: 'y' }] }), null);
  assert.equal(askedIn(null), null); assert.equal(askedIn({ status: 'new' }), null);
});
test('the chat keeps which step answered, and a waiting chat gets the AI answer too', async () => {
  const replies: J[] = [];
  let st: J = { ok: true, ai: true, history: [], email: 'v@example.test' };
  const db = { visitorMessage: async () => st, aiReply: async (_t: string, p: J) => { replies.push(p); return {}; }, handoff: async () => ({}), poll: async () => ({ ok: true }), staffNote: async () => ({}) } as unknown as ChatDb;
  const d = { db, answer: (s: { history: never[] }, text: string) => codeThenAi(b, ai(good), { ...s, text }), known: (s: { history: never[] }, text: string) => siteAnswer(b, ai(good), { ...s, text }) } as unknown as Parameters<typeof visitorAction>[0];
  await visitorAction(d, { action: 'send', token: 'a'.repeat(64), text: ask });
  st = { ok: true, ai: false, facts_only: true, history: [] };
  await visitorAction(d, { action: 'send', token: 'a'.repeat(64), text: ask });
  assert.equal(replies[0]!.model, 'site-ai:stub'); assert.match(String(replies[1]!.body), /ladders\. A team member will still get back/);
});

test('review of Dec 26: a request, a long complaint and a note are not answered away', async () => {
  const a = ai(good);
  for (const t of ["I'd like to book a cleaning. Are you open Saturday?", 'Please cancel my visit. What are your hours?', 'My basement is flooding, do you work weekends?', `${'We were there. '.repeat(120)} I want a refund`]) assert.equal(await siteAnswer(b, a, { text: t }), null, t.slice(0, 40));
  assert.equal(a.seen.length, 0);
  const row = (who: string, body: string, at: string) => ({ at, who, body });
  assert.equal(askedIn({ notes: [row('customer', 'Internal: their hours?', '2026-12-26T10:00:00Z')], message: 'Do you bring ladders?' }), 'Do you bring ladders?');
  assert.equal(askedIn({ team: [row('Sam Lee', 'Internal: their hours?', '2026-12-26T10:00:00Z')], message: 'Do you bring ladders?' }), 'Do you bring ladders?');
});
test('the quotes prove the answer: free is about the same thing, a date and a thing only the visitor named are not in our facts', () => {
  const facts = 'Free quotes for every job. We answer within 5 days. Our crews bring their own ladders to every job.';
  assert.match(groundError(facts, 'Yes, every gutter cleaning job is free.', ['Free quotes for every job.'], 'Is gutter cleaning free')!, /free/);
  assert.match(groundError(facts, 'Yes, your first cleaning is free.', ['Free quotes for every job.'], 'Is the first cleaning free')!, /free/);
  assert.equal(groundError(facts, 'Yes, quotes are free.', ['Free quotes for every job.'], 'Are quotes free'), null);
  assert.match(groundError(facts, 'We answer by May 5.', ['We answer within 5 days.'], 'When do you answer')!, /date/);
  assert.match(groundError(facts, 'Yes, we clean asbestos roofs with ladders.', ['Our crews bring their own ladders to every job.'], 'Do you clean asbestos roofs with ladders?')!, /do not name/);
});
