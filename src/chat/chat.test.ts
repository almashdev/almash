import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAgent, type BrandChat, type ModelCall, type Step } from './agent.ts';
import { nameIn } from './rules.ts';
import { askAbout, browseWords, choicesNow, matching, setTaste, tasteOf } from './cards.ts';
import { amountsIn, checkReply, escalationFor, tidy } from './guardrails.ts';
import { localModel } from './model.ts';
import { handoffFor, replyReach, tasteLine } from './reply-path.ts';

const brand: BrandChat = {
  brand: 'ExampleCo', about: 'the ExampleCo assistant on example.test, a cleaning company.',
  facts: () => 'Visit price: from $120.00. Hours: 9 to 5.', allowed: () => ({ cents: [12000], percents: [] }),
  faqs: [{ topic: 'hours', test: /\bhours\b/, reply: () => 'We are open 9 to 5.' }],
  tools: { quote: { description: 'price for a size', run: async () => ({ ok: true, note: 'total_cents 15000', values: { total_cents: 15000 } }) } },
  lead: async (a) => (a.email ? { ok: true, reference: 'R-1' } : { ok: false, missing: 'email' })
};
const steps = (...s: Step[]): ModelCall => { let i = 0; return async () => ({ ok: true, data: s[Math.min(i++, s.length - 1)]!, usage: { inputTokens: 1, outputTokens: 1 }, model: 'stub' }); };
const input = { history: [], text: 'How much for a small house?' };

test('amounts and escalation', () => {
  assert.deepEqual(amountsIn('It is $1,234.56 or 59 dollars'), [123456, 5900]);
  assert.equal(escalationFor('I want to speak to a manager'), 'person');
  assert.equal(escalationFor('what are your hours'), null);
});
test('a reply with an unknown amount is refused', () => {
  const ctx = { allowedCents: new Set([12000]), allowedPercents: new Set<number>(), neverSay: [] };
  assert.equal(checkReply('It costs $99.00.', ctx).ok, false);
  assert.equal(checkReply('From $120.00.', ctx).ok, true);
  assert.equal(tidy('a \u2014 b', 'ExampleCo'), 'a, b');
});
test('faq needs no model call', async () => {
  const r = await runAgent(brand, steps(), { history: [], text: 'what are your hours' });
  assert.equal(r.model, 'faq'); assert.match(r.reply!, /9 to 5/);
});
test('tool result amounts may be repeated, others not', async () => {
  const ok = await runAgent(brand, steps({ action: 'tool', tool: 'quote', args: {} }, { action: 'reply', reply: 'That is $150.00.' }), input);
  assert.match(ok.reply!, /\$150/);
  const bad = await runAgent(brand, steps({ action: 'reply', reply: 'That is $150.00.' }), input);
  assert.ok(bad.handoff);
});
test('lead needs an email, then thanks', async () => {
  const r = await runAgent(brand, steps({ action: 'start_request', name: 'Sam Lee' }, { action: 'start_request', name: 'Sam Lee', email: 'sam@example.test' }), input);
  assert.match(r.reply!, /R-1/);
});
test('model failure hands over with a note', async () => {
  const fail: ModelCall = async () => ({ ok: false, reason: 'timeout', message: 'slow' });
  const r = await runAgent(brand, fail, input);
  assert.equal(r.ok, false);
  assert.match(handoffFor(r).note!, /could not reply/);
});
test('local model parses a step and reports bad JSON', async () => {
  const f = (body: string) => (async () => new Response(JSON.stringify({ message: { content: body } }), { status: 200 })) as unknown as typeof fetch;
  const good = await localModel({ base: 'http://x', model: 'm', schema: {}, fetch: f('{"action":"reply","reply":"hi"}') })('s', 'p');
  assert.equal(good.ok, true);
  const bad = await localModel({ base: 'http://x', model: 'm', schema: {}, fetch: f('nope') })('s', 'p');
  assert.equal(bad.ok, false);
});

import { COMING, visitorAction, staffAction, type ChatDb, type ChatReplyAway, type StaffDb } from './server.ts';
const tok = 'a'.repeat(64);
const mkdb = (st: Record<string, unknown>) => {
  const calls: string[] = [];
  const db: ChatDb = {
    open: async () => ({ ok: true, token: tok }), poll: async () => ({ ok: true, status: 'ai', messages: [] }), typing: async () => true,
    visitorMessage: async () => st, aiReply: async (_t, p) => { calls.push('aiReply:' + (p.body ?? 'null')); return { ok: true }; },
    handoff: async (_t, r) => { calls.push('handoff:' + r); return { ok: true }; }, contact: async () => ({ ok: true }), staffNote: async (_t, n) => { calls.push('note'); return { ok: true, n }; }
  };
  return { db, calls };
};
test('visitor send: the assistant replies and the reply is stored', async () => {
  const { db, calls } = mkdb({ ok: true, ai: true, history: [] });
  await visitorAction({ db, answer: async () => ({ ok: true, usage: { inputTokens: 0, outputTokens: 0 }, reply: 'Hello', meta: { tools: [] } }) }, { action: 'send', token: tok, text: 'hi' });
  assert.deepEqual(calls, ['aiReply:Hello']);
});
test('visitor send: no reply hands over with a note', async () => {
  const { db, calls } = mkdb({ ok: true, ai: true, history: [] });
  await visitorAction({ db, answer: async () => ({ ok: false, error: 'timeout: slow', usage: { inputTokens: 0, outputTokens: 0 }, meta: { tools: [] } }) }, { action: 'send', token: tok, text: 'hi' });
  assert.deepEqual(calls, ['aiReply:null', 'note', 'handoff:the assistant is not available']);
});
test('a hand-over asks for a way to answer only when there is none, and words that are no contact are refused', async () => {
  const said: Array<string | undefined> = []; let saved = 0;
  const run = async (known: boolean, body: Record<string, unknown>) => {
    const { db } = mkdb({ ok: true, ai: true, history: [], email: known ? 'a@example.test' : null });
    const d = { ...db, poll: async () => ({ ok: true, has_contact: known }), handoff: async (_t: string, _r: string, m?: string) => { said.push(m); return { ok: true }; }, contact: async () => { saved += 1; return { ok: true }; } };
    return visitorAction({ db: d, answer: async () => ({ ok: true, handoff: { reason: 'asked' }, usage: { inputTokens: 0, outputTokens: 0 }, meta: { tools: [] } }) }, { token: tok, ...body });
  };
  for (const known of [true, false]) { await run(known, { action: 'person' }); await run(known, { action: 'send', text: 'help' }); }
  assert.deepEqual(said, [COMING, COMING, undefined, undefined]);
  assert.equal((await run(false, { action: 'contact', phone: 'nonsense' })).ok, false); assert.equal(saved, 0);
  assert.equal((await run(false, { action: 'contact', phone: '+1 555 010 0100' })).ok, true); assert.equal(saved, 1);
});
test('visitor send: a chat a person has taken is not answered by the assistant', async () => {
  const { db, calls } = mkdb({ ok: true, ai: false });
  await visitorAction({ db, answer: async () => { throw new Error('must not run'); } }, { action: 'send', token: tok, text: 'hi' });
  assert.deepEqual(calls, []);
});
test('visitor: a bad token and an unknown action', async () => {
  const { db } = mkdb({});
  assert.equal((await visitorAction({ db, answer: async () => { throw new Error('x'); } }, { action: 'poll', token: 'bad' })).error, 'not_found');
  assert.equal((await visitorAction({ db, answer: async () => { throw new Error('x'); } }, { action: 'zzz', token: tok })).error, 'action');
});
test('staff: unknown actions are refused; errors become answers', async () => {
  const db = { inbox: async () => ({ chats: [] }), counts: async () => ({}), thread: async () => { throw new Error('No such chat'); }, act: async () => ({ ok: true }) };
  assert.equal((await staffAction(db, 'u', { action: 'drop' })).error, 'action');
  assert.equal((await staffAction(db, 'u', { action: 'thread', id: 'x' })).error, 'No such chat');
});

import { rulesAgent, planStep, slotsOf } from './rules.ts';
test('rules: greeting, thanks and an unknown question go to a person', async () => {
  assert.match((await rulesAgent(brand, { history: [], text: 'hello' })).reply!, /Hello/);
  assert.match((await rulesAgent(brand, { history: [], text: 'thanks' })).reply!, /welcome/);
  const r = await rulesAgent(brand, { history: [], text: 'do you clean yachts in the arctic' });
  assert.ok(r.handoff); assert.equal(r.model, 'rules');
});
test('rules: a request asks for the name, then starts once name and email are given', async () => {
  const first = await rulesAgent(brand, { history: [], text: 'I need a quote for my house' });
  assert.match(first.reply!, /full name/);
  const history = [{ sender: 'visitor' as const, body: 'I need a quote for my house' }, { sender: 'ai' as const, body: first.reply! }];
  const done = await rulesAgent(brand, { history, text: 'my name is Sam Lee, sam@example.test' });
  assert.match(done.reply!, /R-1/);
  assert.deepEqual(slotsOf({ history, text: 'my name is Sam Lee, sam@example.test' }), { name: 'Sam Lee', email: 'sam@example.test', phone: undefined });
  assert.equal(planStep({ history: [], text: 'what is the meaning of life' }).action, 'handoff');
});
test('rules: a signed-in customer is not made into a request by an answer that only holds the word email', () => {
  const say = (body: string, text: string) => planStep({ history: [{ sender: 'ai', body }], text, name: 'Sam Lee', email: 'sam@example.test' }).action;
  assert.equal(say('Yes. We email you a proof before we print.', 'ok thank you'), 'reply');
  assert.equal(say('Your request R-1 is in. We answer by email.', 'thanks'), 'reply');
  for (const q of ['I still need your email or phone number.', 'What is your email?', 'Please leave your phone number or email in case we get cut off.']) assert.equal(say(q, 'you have it'), 'start_request', q);
});
test('a business with no phone line asks for an email only', async () => {
  const b = { ...brand, emailOnly: true };
  const first = await rulesAgent(b, { history: [], text: 'I need a quote for my house, call 416 555 0199, my name is Sam Lee' });
  assert.match(first.reply!, /your email\b/); assert.doesNotMatch(first.reply!, /phone/i);
  assert.match(withContactAsk('We do that.', { history: [] }, true), /best email to reach you/);
  assert.match(withContactAsk('We do that.', { history: [] }), /phone number or email/);
});
test('rules: a bare name is a whole part of the answer, never the first words of a sentence', () => {
  const is = (t: string) => slotsOf({ history: [{ sender: 'ai', body: 'I still need your full name.' }], text: t });
  for (const t of ['Sam Lee, sam@example.test', 'sam@example.test Sam Lee', 'Sam Lee +1 555 010 0100 and I live in Milton', 'sure, sam lee', 'Sam Lee thanks']) assert.equal(is(t).name, 'Sam Lee', t);
  for (const t of ['Best way sam@example.test', 'Booking for Saturday? 416-555-0100', 'My account manager is Bob, call me 416-555-0100', 'send it to sam@example.test', 'Any update', 'Still there', 'Not yet']) assert.equal(is(t).name, undefined, t);
  assert.equal(is('my account number is 123456, call me at 416-555-0100').phone, '4165550100');
  assert.equal(is('Order number 1234567890').phone, undefined);
});
test('rules: escalation words still go to a person first', async () => {
  const r = await rulesAgent(brand, { history: [], text: 'I want a refund' });
  assert.equal(r.handoff?.escalation, 'payment');
});

test('instant reply: a payment or problem question carries a fixed line, a brand line overrides it, an insurance question is the brand\'s own', async () => {
  const pay = await rulesAgent(brand, { history: [], text: 'I was charged twice' });
  assert.match(handoffFor(pay).hold!, /check the payment/);
  const mine = { ...brand, hold: { payment: 'Thanks. We are looking at the charge now.' }, escalate: [['insurance', /\b(insurance|coverage)\b/i]] as Array<['insurance', RegExp]> };
  assert.equal(handoffFor(await rulesAgent(mine, { history: [], text: 'refund please' })).hold, 'Thanks. We are looking at the charge now.');
  assert.equal(handoffFor(await rulesAgent(brand, { history: [], text: 'I want to complain' })).hold, undefined);
  assert.equal(handoffFor(await rulesAgent(brand, { history: [], text: 'is there insurance' })).hold, undefined);
  const ins = await rulesAgent({ ...mine, hold: { insurance: 'You can add a plan to your request. Its price shows before you pay.' } }, { history: [], text: 'how does insurance work' });
  assert.equal(ins.handoff?.escalation, 'insurance');
  assert.match(handoffFor(ins).hold!, /plan/);
});

test('instant reply: the visitor reads the line at once only when we can reach them later; staff are alerted either way', async () => {
  const calls: Array<[string, string | undefined]> = [];
  const mk = (contact: { email?: string; phone?: string }) => ({
    db: { visitorMessage: async () => ({ ok: true, ai: true, history: [], ...contact }), aiReply: async () => ({}), staffNote: async () => ({}), poll: async () => ({ ok: true }),
      handoff: async (_t: string, reason: string, message?: string) => { calls.push([reason, message]); return {}; } } as never,
    answer: () => rulesAgent(brand, { history: [], text: 'I was charged twice' })
  });
  const body = { action: 'send', token: 'a'.repeat(64), text: 'I was charged twice' };
  await visitorAction(mk({ email: 'a@example.test' }), body);
  await visitorAction(mk({}), body);
  assert.match(calls[0]![1]!, /check the payment/);
  assert.equal(calls[1]![1], undefined);
  assert.equal(calls[0]![0], calls[1]![0]);
});

test('the page a chat was opened on is kept without a private key', async () => {
  let page: unknown;
  await visitorAction({ db: { open: async (p: { page?: unknown }) => { page = p.page; return { ok: true }; } } as never, answer: async () => ({}) as never }, { action: 'open', page: `/pay/${'ab12'.repeat(16)}` });
  assert.equal(page, '/pay/private');
});

test('the reply box says where an answer goes, and when nobody reads it', () => {
  const at = { visitor_online: false, email: 'ana@example.test' };
  assert.deepEqual([replyReach({ ...at, visitor_online: true }).ok, replyReach(at).ok, replyReach({ ...at, email_stopped: true }).ok, replyReach({ visitor_online: false }).ok], [true, true, false, false]);
  assert.match(replyReach({ visitor_online: false, phone: '+1 555 0100' }).text, /Call or text/);
  assert.equal(tasteLine([{ name: 'Tent', liked: false }, { name: 'Drill', liked: true }]), 'Likes: Drill. Not for them: Tent.');
});

test('a staff reply is emailed only when the visitor has left and gave an email; a failed email never fails the reply (REQ-035)', async () => {
  const sent: ChatReplyAway[] = [];
  let state: Record<string, unknown> = {};
  const db: StaffDb = { inbox: async () => ({}), counts: async () => ({}), thread: async () => state, act: async () => ({ ok: true }), away: async (m) => { sent.push(m); } };
  const reply = (d = db) => staffAction(d, 'u', { action: 'reply', id: 'c1', body: ' Yes, Saturday works. ' });
  state = { email: 'ana@example.test', name: 'Ana', visitor_online: true }; await reply();
  state = { email: null, visitor_online: false }; await reply();
  assert.equal(sent.length, 0);
  state = { email: 'ana@example.test', name: 'Ana', visitor_online: false }; await reply();
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0]!.chat, sent[0]!.email, sent[0]!.name, sent[0]!.body], ['c1', 'ana@example.test', 'Ana', 'Yes, Saturday works.']);
  assert.match(sent[0]!.once, /^chat_reply:c1:\d+:\w+$/);
  await staffAction(db, 'u', { action: 'reply', id: 'c1', body: 'And bring a truck.' });
  assert.notEqual(sent[1]!.once, sent[0]!.once, 'a second answer is emailed too');
  sent.pop();
  assert.equal((await reply({ ...db, away: async () => { throw new Error('down'); } })).ok, true);
  await staffAction(db, 'u', { action: 'note', id: 'c1', body: 'x' });
  assert.equal(sent.length, 1);
});

import { knownAnswer, withContactAsk } from './agent.ts';
import { WAITING_TAIL } from './same.ts';
test('a chat that waits for a person still gets the known answer, and only that (REQ-1145)', async () => {
  const b: BrandChat = { brand: 'X', about: 'x', facts: () => '', allowed: () => ({ cents: [], percents: [] }), tools: {}, lead: async () => { throw new Error('must not run'); },
    faqs: [{ topic: 'pay', test: /debit|deposit|pay/, reply: () => 'You can pay by card or e-Transfer.' }] };
  const known = (st: { history: import('./agent.ts').Turn[] }, text: string) => knownAnswer(b, { history: st.history, text });
  const answer = async () => { throw new Error('must not run'); };
  const say = async (st: Record<string, unknown>, text: string, deps: Record<string, unknown> = { known }) => { const { db, calls } = mkdb({ ok: true, ai: false, status: 'waiting', history: [], ...st }); await visitorAction({ db, answer, ...deps }, { action: 'send', token: tok, text }); return calls; };
  assert.deepEqual(await say({ facts_only: true }, 'can I pay with debit?'), [`aiReply:You can pay by card or e-Transfer. ${WAITING_TAIL}`]);
  assert.deepEqual(await say({ facts_only: true }, 'where is he'), []);
  for (const own of ['why was my deposit kept', 'you charged my debit card', 'I want to pay, talk to a person']) assert.deepEqual(await say({ facts_only: true }, own), [], own);
  assert.deepEqual(await say({ facts_only: false }, 'can I pay with debit?'), [], 'a person took it');
  assert.deepEqual(await say({ facts_only: true }, 'can I pay with debit?', {}), [], 'a brand without known stays as it was');
  assert.deepEqual(await say({ facts_only: true }, 'can I pay with debit?', { known: () => { throw new Error('x'); } }), []);
});
test('items come as cards: liked first, turned down left out, an unknown amount refused, a wish goes to the team', async () => {
  const card = (id: string, name: string) => ({ id, name, href: `/i/${id}?k=1`, photo: `https://elsewhere.test/${id}.jpg` });
  const b: BrandChat = { ...brand, items: async ({ text }) => (/drill|saw/.test(text) ? { reply: 'I found these, from $40.00 a day:', cents: [4000], cards: [card('a', 'Saw'), card('b', 'Drill')] } : /tent/.test(text) ? { reply: 'From $99.00.', cards: [card('t', 'Tent')] } : null) };
  const stop = steps({ action: 'handoff' }), ask = (text: string, more = {}) => runAgent(b, stop, { history: [], text, ...more });
  assert.deepEqual((await ask('a drill or a saw', { liked: ['b'] })).meta.ui, { cards: [{ id: 'b', name: 'Drill', href: '/i/b' }, { id: 'a', name: 'Saw', href: '/i/a' }] });
  assert.deepEqual((await ask('a drill', { passed: ['b'] })).meta.ui?.cards?.map((c) => c.id), ['a']);
  const none = await ask('a drill', { passed: ['a', 'b'] });
  assert.match(none.reply!, /^You said no to everything/); assert.equal(none.meta.ui, undefined);
  assert.ok((await ask('a tent')).handoff);
  assert.ok((await ask(askAbout({ name: 'the drill' }))).handoff);
  assert.equal((await ask('drill, sam@example.test')).meta.ui, undefined);
  assert.equal((await ask('where is my order of a drill')).meta.ui, undefined);
  // a card named like a complaint is still an item; the same words about something this chat was not shown are not
  const shown = [{ sender: 'ai' as const, body: 'x', meta: { ui: { cards: [{ id: 'n', name: 'Tennis court net' }] } } }];
  assert.equal((await runAgent(b, stop, { history: shown, text: 'I am interested in Tennis court net.' })).handoff?.escalation, undefined);
  assert.equal((await ask('I am interested in Tennis court net.')).handoff?.escalation, 'legal');
  // a question with choices only, and an email only business
  const c = await runAgent({ ...brand, emailOnly: true, items: async () => ({ reply: 'Which kind?', cards: [], choices: ['Home', 'Work'] }) }, stop, { history: [], text: 'cleaning' });
  assert.deepEqual(c.meta.ui, { choices: ['Home', 'Work'] }); assert.doesNotMatch(c.reply!, /phone/);
});
test('what somebody wants is never taken for their name', () => {
  for (const s of ['I am interested in Party tent.', "I'm looking for a cleaner", 'i am not sure', 'I am from Whitby']) assert.equal(nameIn(s, false), undefined, s);
  for (const [s, asked] of [['Happy Singh', true], ['David On', true], ['my name is Jane Free', false]] as const) assert.equal(nameIn(s, asked), s.replace('my name is ', ''));
  assert.equal(nameIn("I'm Maya Chen from Whitby", false), 'Maya Chen');
});
test('what a visitor wants to look at', () => {
  assert.deepEqual(browseWords('What do you have?'), []);
  assert.deepEqual(browseWords('do you have any party tents in Markham'), ['party', 'tent', 'markham']);
  assert.deepEqual(browseWords('party tent'), ['party', 'tent']);
  assert.deepEqual(browseWords('Do you clean windows?'), ['clean', 'window']);
  for (const s of ['how long does window cleaning take', 'when do you open', 'can I cancel my booking', 'I want to cancel my cleaning', 'is window cleaning included', 'thank you', 'good morning', 'I want my money back', 'do you have a phone number', 'are you available this week', 'are you open today', 'what can I do', '']) assert.equal(browseWords(s), null, s);
  assert.deepEqual(matching(['Window Cleaning', 'Gutter Cleaning', 'Snow Removal'], ['gutter', 'cleaning'], (x) => x), ['Gutter Cleaning', 'Window Cleaning']);
  // a card is no answer to a question it hardly touches (live try of Dec 26)
  assert.deepEqual(matching(['Pressure washing siding'], browseWords('do you take down wasp nests before you wash the siding?')!, (x) => x), []);
  assert.deepEqual(matching(['Pressure washing siding'], browseWords('do you wash siding in Oakville?')!, (x) => x), ['Pressure washing siding']);
});
test('cards and choices the visitor sees: one state for the website and the app', () => {
  const a = setTaste(null, 'x', true), b = setTaste(a, 'x', false), c = setTaste(b, 'x', null);
  assert.deepEqual([tasteOf(null, 'x'), tasteOf(a, 'x'), tasteOf(b, 'x'), tasteOf(c, 'x')], [null, true, false, null]);
  assert.deepEqual(b, { liked: [], passed: ['x'] });
  const ask = { sender: 'ai', ui: { choices: ['Home'] } };
  assert.deepEqual(choicesNow([], 'ai', ['Hi']), ['Hi']); assert.deepEqual(choicesNow([], 'ai', null), []);
  assert.deepEqual(choicesNow([ask], 'ai'), ['Home']); assert.deepEqual(choicesNow([ask], 'closed'), []);
  assert.deepEqual(choicesNow([ask, { sender: 'visitor' }], 'ai'), []);   // answered already
});

test('REQ-150: the same answer never comes twice in a row, whatever its opening words', async () => {
  const { sameAnswer, saidAlready } = await import('./same.ts');
  assert.ok(sameAnswer('Good question. We are open 9 to 5.', 'Sure, we are open 9 to 5'));
  assert.ok(sameAnswer('We are open 9 to 5. In case we get cut off, what is the best phone number or email to reach you?', 'We are open 9 to 5. A team member will still get back to you.'));
  assert.equal(sameAnswer('We are open 9 to 5.', 'We are closed on Sunday.'), false);
  assert.equal(sameAnswer('Thanks!', 'Hello!'), false);
  // the same start with another figure, day or date is a new answer
  const at = (x: string) => `Yes, our crew can come to your house and do all of the windows outside on ${x}.`;
  for (const [a, b] of [['Monday at 9 am', 'Tuesday at 9 am'], ['Monday at 9 am', 'Monday at 9 pm'], ['March 3', 'March 4'], ['Monday for $120', 'Monday for $140'], ['two days', 'three days']] as const) assert.equal(sameAnswer(at(a), at(b)), false, b);
  assert.ok(sameAnswer(at('Monday at 9 am'), `Sure, ${at('Monday at 9 am')} See you then.`));
  assert.ok(saidAlready([{ sender: 'ai', body: 'We bring ladders.\n\nWe are open 9 to 5.' }], 'We are open 9 to 5.'));
  const ask = 'what are your hours', first = await runAgent(brand, steps(), { history: [], text: ask });
  const history = [{ sender: 'visitor' as const, body: ask }, { sender: 'ai' as const, body: first.reply! }];
  const again = await rulesAgent(brand, { history, text: 'your hours?' });
  assert.equal(again.reply, undefined); assert.ok(again.handoff);
  assert.equal(knownAnswer(brand, { history, text: 'your hours?' }), null);
  // another answer in between: the question may be answered again
  assert.match((await rulesAgent(brand, { history: [...history, { sender: 'ai', body: 'We bring ladders.' }], text: 'your hours?' })).reply!, /9 to 5/);
  const model = await runAgent(brand, steps({ action: 'reply', reply: 'Good question! We are open 9 to 5.' }), { history, text: 'And when do you close?' });
  assert.equal(model.handoff?.reason, 'the assistant had only the same answer again');
});
test('REQ-150: the planner asks for a detail once in the same words, and a second hello gets another line', async () => {
  const q = await rulesAgent(brand, { history: [], text: 'I need a quote' });
  const history = [{ sender: 'visitor' as const, body: 'I need a quote' }, { sender: 'ai' as const, body: q.reply! }];
  assert.ok((await rulesAgent(brand, { history, text: 'I need a quote' })).handoff);
  assert.match((await rulesAgent(brand, { history, text: 'my name is Maya Chen' })).reply!, /email or phone/);
  const hi = await rulesAgent(brand, { history: [], text: 'hello', email: 'v@example.test' });
  const two = await rulesAgent(brand, { history: [{ sender: 'ai', body: hi.reply! }], text: 'hello', email: 'v@example.test' });
  assert.match(two.reply!, /^I am here/);
});
test('REQ-150: the same cards with the same words go on, other cards are a new answer', async () => {
  const card = (id: string) => ({ id, name: id });
  let ids = ['a'];
  const shop: BrandChat = { ...brand, items: async () => ({ reply: 'These fit what you ask.', cards: ids.map(card) }) };
  const one = await rulesAgent(shop, { history: [], text: 'a tent please' });
  assert.equal(one.model, 'items');
  const history = [{ sender: 'ai' as const, body: one.reply!, meta: one.meta as Record<string, unknown> }];
  assert.ok((await rulesAgent(shop, { history, text: 'a tent please' })).handoff);
  ids = ['b'];
  assert.equal((await rulesAgent(shop, { history, text: 'another tent please' })).model, 'items');
});
