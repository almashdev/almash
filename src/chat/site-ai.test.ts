import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { BrandChat, Turn } from './agent.ts';
import { noFree } from './guardrails.ts';
import { askedIn, codeThenAi, groundError, numbered, REST, siteAnswer, siteFacts, type SiteAi } from './site-ai.ts';
import { visitorAction, type ChatDb } from './server.ts';
import { FAMILIES, HOODIES, OFFICE, TENT } from './parts.test.ts';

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
  for (const t of ['Can I get a quote for my ladder?', 'I need a quote', 'Can we book it for Monday?', 'Could someone give me a quote?', 'Is it possible to book Monday?']) assert.match((await codeThenAi(b, a, turn(t))).reply!, /full name/, t);
  assert.equal(a.seen.length, 0);
  // the question beside the request is answered too, or goes on to an agent; our question for the name stays
  for (const t of ['I need gutter cleaning, is Friday ok?', 'Looking for window cleaning. Do you do Oakville?', 'Hi, I need help moving, are you available Friday?']) {
    const r = await codeThenAi(b, ai({ sure: false }), turn(t));
    assert.match(r.reply!, /full name/, t); assert.match(r.handoff!.reason, /^still to answer: .*(Friday|Oakville)/, t);
  }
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

// Jan 1 2027, live: code answered one question of two, and nobody ever saw the other one
const shop: BrandChat = { ...b, facts: () => 'A proof is sent before anything is printed. To change your days, write to us in the chat of the rental.',
  faqs: [{ topic: 'pets', test: /\b(pet|dog)s?\b/, reply: () => 'Pets depend on the place.' }],
  items: async ({ text }) => (/\btent\b/.test(text) ? { cards: [{ id: 't', name: 'Tent' }], reply: 'This is what I found.' } : null) };
const fits = { sure: true, facts: [1], answer: 'Yes, a proof is sent before anything is printed.' };
const mixed = (ok: RegExp, j: J) => { const a = ai(j), all = a.ask; a.ask = async (c, ms) => (/^FACTS/.test(c.user) && !ok.test(c.user.split('QUESTION:\n')[1]!) ? { ok: true, content: '{"sure":false}', promptTokens: 1, outputTokens: 1, model: 'stub' } : all(c, ms)); return a; };
test('a message with two questions: what code and the AI leave open goes on to an agent, under the answer', async () => {
  const tent = await codeThenAi(shop, ai({ sure: false }), turn(TENT));
  assert.equal(tent.reply, 'This is what I found.'); assert.equal(tent.meta.ui?.cards?.length, 1);
  assert.match(tent.handoff!.reason, /^still to answer: what happens if it rains/);
  const rain = await codeThenAi(shop, mixed(/^what happens/, { sure: true, facts: [2], answer: 'To change your days, write to us in the chat of the rental.' }), turn(TENT));
  assert.match(rain.reply!, /^This is what I found\.\n\nTo change your days/); assert.equal(rain.handoff, undefined);
  const hood = await codeThenAi(shop, mixed(/^can I see one/, fits), turn(HOODIES));
  assert.match(hood.reply!, /^Yes, a proof is sent[^]*full name/); assert.equal(hood.handoff!.reason, 'still to answer: Can it be done in time');
  assert.match((await codeThenAi(shop, null, turn('We are coming with a dog. Which place would you suggest?'))).handoff!.reason, /suggest/);
  for (const t of [FAMILIES, OFFICE]) { const r = await codeThenAi(shop, null, turn(t)); assert.ok(r.handoff, t); }
  assert.match((await codeThenAi(shop, null, turn(FAMILIES))).handoff!.reason, /suggest \/ can we get in before noon/);
  assert.match((await codeThenAi(shop, null, { history: [], text: 'Are dogs fine, and can we get in before noon?' })).reply!, /^Pets depend on the place\. In case we get cut off/);
});
test('a message whose questions are all answered stays with the site, and one question is answered as before', async () => {
  const two = { ...shop, faqs: [...shop.faqs!, { topic: 'hours', test: /\bhours\b/, reply: () => 'We are open 9 to 5.' }] };
  const r = await codeThenAi(two, null, turn('Are dogs welcome, and what are your hours?'));
  assert.equal(r.reply, 'Pets depend on the place.\n\nWe are open 9 to 5.'); assert.equal(r.handoff, undefined);
  assert.equal((await codeThenAi(two, null, turn('We have a dog. Is that fine with your hours?'))).reply !== undefined, false);
  assert.equal((await codeThenAi(two, null, turn('what are your hours?'))).handoff, undefined);
});
test('an email or a form is answered by code only when every question of it is', async () => {
  const two = 'Are dogs welcome, and can we get in before noon?';
  assert.equal(await siteAnswer(shop, null, { text: two }), null);
  assert.equal((await siteAnswer(shop, null, { text: two, waits: true }))?.reply, 'Pets depend on the place.');
});
test('the open question: the visitor reads the answer, then that the rest comes; an address typed while waiting is kept', async () => {
  const calls: unknown[][] = [];
  const db = (st: J) => ({ visitorMessage: async () => ({ ok: true, history: [], ...st }), aiReply: async (_t: string, p: J) => { calls.push(['say', p.body]); return {}; }, handoff: async (_t: string, why: string, m?: string) => { calls.push(['on', why, m]); return {}; },
    contact: async (_t: string, p: J) => { calls.push(['contact', p]); return {}; }, staffNote: async () => ({}), poll: async () => ({ ok: true }) }) as unknown as ChatDb;
  const answer = (_st: unknown, text: string) => codeThenAi(shop, null, turn(text)), token = 'a'.repeat(64);
  await visitorAction({ db: db({ ai: true }), answer }, { action: 'send', token, text: TENT });
  assert.deepEqual(calls.map((c) => c[0]), ['say', 'on']); assert.match(String(calls[1]![1]), /rains/); assert.match(String(calls[1]![2]), /rest of your question/);
  calls.length = 0;
  await visitorAction({ db: db({ ai: false, facts_only: true }), answer }, { action: 'send', token, text: 'Sam Lee, sam@example.test' });
  await visitorAction({ db: db({ ai: false, facts_only: true }), answer }, { action: 'send', token, text: 'call me' });
  await visitorAction({ db: db({ ai: false, facts_only: true }), answer }, { action: 'send', token, text: 'Order number 1234567890' });
  await visitorAction({ db: db({ ai: false, facts_only: true }), answer }, { action: 'send', token, text: 'send it to sam@example.test' });
  assert.deepEqual(calls, [['contact', { email: 'sam@example.test', name: undefined }], ['contact', { email: 'sam@example.test', name: undefined }]]);
  // we asked for the name, then a question of the same message went on to an agent: the name still starts the request
  calls.length = 0;
  const history: Turn[] = [{ sender: 'visitor', body: 'I need gutter cleaning, is Friday ok?' }, { sender: 'ai', body: 'Happy to pass this to our team. I still need your full name and your email or phone number.' }, { sender: 'ai', body: REST, meta: { handoff: true } }, { sender: 'visitor', body: 'Sam Lee, sam@example.test' }];
  await visitorAction({ db: db({ ai: false, facts_only: true, history }), answer: (st, text) => codeThenAi(shop, null, { ...st, text }) }, { action: 'send', token, text: 'Sam Lee, sam@example.test' });
  assert.deepEqual(calls[0], ['contact', { email: 'sam@example.test', name: 'Sam Lee' }]); assert.match(String(calls[1]![1]), /reference R-1/); assert.equal(calls.length, 2);
  // with a question beside the name the request still starts once, and we say so; "Any update" starts nothing
  const say = async (text: string, st: J = {}) => { calls.length = 0; await visitorAction({ db: db({ ai: false, facts_only: true, history, ...st }), answer: (s, t) => codeThenAi(shop, mixed(/proof/, fits), { ...s, text: t }) }, { action: 'send', token, text }); return calls.filter((c) => c[0] === 'say').map((c) => String(c[1])); };
  assert.match((await say('My name is Sam Lee, sam@example.test. Do you send a proof?'))[0]!, /proof is sent[^]*reference R-1/);
  for (const t of ['Any update', 'Still there', 'Not yet']) assert.deepEqual(await say(t, { email: 'sam@example.test' }), [], t);
});
test('REQ-150: a question asked again goes to the AI, and the same answer of the AI goes to an agent', async () => {
  const q = { sender: 'visitor' as const, body: 'what are your hours' }, history = [q, { sender: 'ai' as const, body: 'We are open 9 to 5.' }];
  const a = ai({ sure: true, facts: [1], answer: 'A visit is from $120.00.' });
  await codeThenAi(b, a, { history, text: 'what are your hours please', email: 'v@example.test' });
  assert.ok(a.seen.length > 0);
  const r = await codeThenAi(b, ai(good), { history: [{ sender: 'ai', body: `Good question. ${good.answer}` }], text: ask, email: 'v@example.test' });
  assert.equal(r.reply, undefined); assert.equal(r.meta.site_ai, 'only the same answer again');
  assert.equal(await siteAnswer(b, null, { text: 'what are your hours', history }), null);
  assert.equal(await siteAnswer(b, ai(good), { text: ask, history: [{ sender: 'ai', body: good.answer }] }), null);
});
test('REQ-145: our own answer never says "free", and only after its facts are checked', async () => {
  for (const [said, want] of [
    ['Parking is free of charge. Feel free to come early.', 'Parking is at no charge. Please come early.'],
    ['Quotes are free.', 'Quotes are at no charge.'],
    ['Free quotes for every job.', 'No-charge quotes for every job.'],
    ['You get a free quote for free!', 'You get a no-charge quote at no charge!'],
    ['It is completely free for you, and we are free on Monday.', 'It is at no charge for you, and we are available on Monday.'],
    ['The room is smoke-free and free of dust. Call the toll-free line.', 'The room is no-smoke and without dust. Call the no-charge line.'],
    ['The slot is free tomorrow.', 'The slot is available tomorrow.'],
    ['See https://kit.example/free-quote or /free/now. A free-standing sign is $90.', 'See https://kit.example/free-quote or /free/now. A free-standing sign is $90.'],
    ['Nothing here changes.\n\nFreedom stays.', 'Nothing here changes.\n\nFreedom stays.'],
  ] as const) { assert.equal(noFree(said), want); assert.equal(noFree(want), want); }
  const free: BrandChat = { ...b, facts: () => 'We work in Toronto. Visits with a ladder are free for every new job.', faqs: [{ topic: 'hours', test: /\bhours\b/, reply: () => 'We are open 9 to 5. Feel free to come by.' }] };
  let checked = '';
  const a: SiteAi = { ...ai({ ...good, answer: 'Yes, visits with a ladder are free for every new job.' }), refuse: async (t) => { checked = t; return null; } };
  assert.equal((await codeThenAi(free, a, turn('Is a visit with a ladder free'))).reply, 'Yes, visits with a ladder are at no charge for every new job.');
  assert.match(checked, /are free/);
  assert.equal((await codeThenAi(free, null, turn('What are your hours?'))).reply, 'We are open 9 to 5. Please come by.');
  assert.equal((await siteAnswer(free, null, { text: 'What are your hours?' }))?.reply, 'We are open 9 to 5. Please come by.');
});

test('what our people tell customers is a fact of the website AI: it may say it, with the figures of that line and no other', async () => {
  const known = [{ ask: 'When do I get my deposit back?', answer: 'Your deposit of $200 comes back within 7 days.' }, { ask: 'Which door is yours?', answer: 'The one with the blue door, around the back.' }], k: BrandChat = { ...b, known };
  const f = siteFacts(k, { text: 'which door do I take' });
  assert.ok(f.indexOf('blue door') < f.indexOf('deposit of'), 'the line with their words first'); assert.ok(f.startsWith(FACTS));
  const n = (t: string) => numbered(siteFacts(k, { text: t })).findIndex((x) => /blue door|deposit of/.test(x.text) && (t.includes('deposit') ? /deposit/.test(x.text) : /blue/.test(x.text))) + 1;
  const q = 'Is the deposit returned the same week', ok = ai({ sure: true, facts: [n(q)], answer: 'Your deposit of $200 comes back within 7 days.' });
  assert.equal((await codeThenAi(k, ok, turn(q))).reply, 'Your deposit of $200 comes back within 7 days.');
  assert.match(ok.seen[0]!, /\(When do I get my deposit back\?\) Your deposit of \$200/);
  for (const answer of ['Your deposit of $300 comes back within 7 days.', 'Your deposit of $200 comes back within 9 days.']) assert.ok((await codeThenAi(k, ai({ sure: true, facts: [n(q)], answer }), turn(q))).handoff, answer);
  // a long facts block never pushes the list out, and a brand without the list is as before
  const long = siteFacts({ ...k, facts: () => 'We clean. '.repeat(4000) }, { text: 'which door' }); assert.ok(long.length <= 24_001 && long.includes('blue door'));
  assert.equal(siteFacts({ ...b, known: [] }, { text: 'x' }), siteFacts(b, { text: 'x' }));
});
