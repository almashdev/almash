// Live chat assistant (kit 0.4.0; from CarmaCars web/src/features/chat/agent.ts, made brand-neutral). One visitor
// message in, one reply (or a hand-over to a person) out. The model never computes a price: it calls the brand's
// tools (quote, search, availability, anything the brand registers), which read the database, and its reply may only
// repeat amounts those tools returned (guardrails.ts). Dependencies are passed in, so tests run it with a stub model.
import { amountsIn, centsIn, checkReply, escalationFor, ESCALATION_HOLD, ESCALATION_WORDS, isOwnCase, percentsIn, tidy, type Escalation, type ReplyContext } from './guardrails.ts';

import { CONTACT_ASK, EMAIL_ASK, NO_RULE, lastAnswer, saidAlready } from './same.ts';
import { ALL_PASSED, asksShown, cardsFor, isAskAbout, type ChatCard, type ChatUi } from './cards.ts';

export interface Usage { inputTokens: number; outputTokens: number }
export interface Step {
  action: 'reply' | 'tool' | 'start_request' | 'handoff';
  reply?: string; tool?: string; args?: Record<string, unknown>;
  name?: string; email?: string; phone?: string; note?: string; reason?: string;
}
export type ModelCall = (system: string, prompt: string) => Promise<
  { ok: true; data: Step; usage: Usage; model: string } | { ok: false; reason: string; message: string; usage?: Usage }>;

export interface ChatTool {
  /** One line the model reads: what the tool does and the args it needs (names and formats). */
  description: string;
  /** Runs against the database. `note` is the line the model reads next; `values` carries amounts the reply may repeat. */
  run(args: Record<string, unknown>): Promise<{ ok: boolean; note: string; values?: unknown }>;
}
export interface Faq { topic: string; test: RegExp; reply: () => string }
export interface Turn { sender: 'visitor' | 'ai' | 'staff' | 'system'; body: string; meta?: Record<string, unknown> }

export interface BrandChat {
  brand: string;
  /** What the assistant is, one or two sentences ("the assistant in the live chat of x.ca, a ... business in ..."). */
  about: string;
  /** The facts block: settings, rules, offerings. Every amount here may be repeated by the assistant. */
  facts(focus: { text: string; page?: string | null; item?: string | null }): string;
  /** Amounts and percentages the facts state (rates, fees), on top of what tools return. */
  allowed(): { cents: Iterable<number>; percents: Iterable<number> };
  neverSay?: string[];
  blocked?: RegExp;
  faqs?: Faq[];
  /** What our people tell customers: app.site_knowledge() of sql/agents-knowledge.sql.tmpl. The website's AI (site-ai.ts) reads the lines as facts. */
  known?: Array<{ ask: string; answer: string }>;
  tools: Record<string, ChatTool>;
  /** Items of this business that fit what the visitor asks for, read from the database; null when the message asks for none. Shown as cards. */
  items?(ask: { text: string; page?: string | null; item?: string | null; /** ids to put first */ liked: string[]; /** ids to leave out, so others take their place */ passed: string[] }): Promise<ItemAnswer | null>;
  lead(args: Record<string, string | number | undefined>): Promise<{ ok: boolean; missing?: string; reference?: string }>;
  /** Extra escalation patterns for this business (a repair, a delivery gone wrong). */
  escalate?: Array<[Escalation, RegExp]>;
  /** Instant reply: the fixed line a visitor reads at once for each escalation topic, in the brand's voice (overrides ESCALATION_HOLD). */
  hold?: Partial<Record<Escalation, string>>;
  /** This business has no phone line: the assistant asks for an email and never for a number. Give the widget `emailOnly` too. */
  emailOnly?: boolean;
  /** Said after a lead is stored. */
  leadThanks?(name: string | undefined, reference: string): string;
}
/** `reply` names the items in words too: give a function to name only the ones still shown. `cents`: the amounts the words may state. `choices`: buttons that send their own words. */
export interface ItemAnswer { reply: string | ((shown: ChatCard[]) => string); cards: ChatCard[]; choices?: string[]; cents?: number[] }
export interface AgentInput { /** ids of cards the visitor liked and turned down */ liked?: string[]; passed?: string[];
  history: Turn[]; text: string; page?: string | null; item?: string | null; name?: string | null; email?: string | null; phone?: string | null }
/** `reply` and `handoff` together: one question of the message is answered, the rest is still open and goes on to an agent. */
export interface AgentResult {
  reply?: string; handoff?: { reason: string; escalation?: Escalation; hold?: string }; model?: string; ok: boolean; error?: string;
  usage: Usage;
  meta: { tools: Array<{ name: string; args: Record<string, unknown>; ok: boolean }>; refused?: string[]; cents?: number[]; faq?: string; ui?: ChatUi; /** the website's AI (site-ai.ts): 'answered', or why it did not */ site_ai?: string };
}

export const STEP_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['reply', 'tool', 'start_request', 'handoff'] },
    reply: { type: 'string' }, tool: { type: 'string' }, args: { type: 'object' },
    name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, note: { type: 'string' }, reason: { type: 'string' }
  },
  required: ['action']
} as const;

const asksContact = (s: string) => /\b(phone|number|email|e-mail)\b/i.test(s);
/** A reply with the contact question added, when it is the first answer and nothing asks it already. */
export function withContactAsk(reply: string, input: Pick<AgentInput, 'email' | 'phone' | 'history'>, emailOnly = false): string {
  if (input.email || input.phone || asksContact(reply)) return reply;
  if (input.history.some((t) => t.sender === 'ai' && !(t.meta as { greeting?: boolean } | undefined)?.greeting)) return reply;
  return `${reply} ${emailOnly ? EMAIL_ASK : CONTACT_ASK}`;
}

export function systemFor(b: BrandChat): string {
  const tools = Object.entries(b.tools).map(([n, t]) => `- ${n}: ${t.description}`).join('\n');
  return `You are ${b.about}
Answer in plain, friendly, short sentences (at most 4 sentences). Never use long dashes. Write the brand as ${b.brand}.
Use only the FACTS and the TOOL RESULTS. Never invent a price, a fee, a date, an item or a policy. Never compute a price yourself: call a tool, then copy the amounts exactly as the tool result gives them.
Never offer a discount, a promo code or a price change. Never promise that anything is held, booked or confirmed until the FACTS say it is. Never give legal advice.
Hand over to a person (action "handoff") for complaints, problems, payments, refunds, legal questions, anything you are not sure about, or when the visitor asks for a person.
To start a request for the visitor, collect their full name, email and phone and what they want, then use action "start_request".
TOOLS (action "tool", with "tool" and "args"):
${tools}
Answer with one JSON object: {"action": "reply" | "tool" | "start_request" | "handoff", "reply": "text for the visitor (for reply and handoff)", "tool": "name", "args": {...}, "name": "", "email": "", "phone": "", "note": "", "reason": ""}.`;
}

function transcript(history: Turn[]): string {
  return history.slice(-12).map((t) => `${t.sender === 'visitor' ? 'Visitor' : t.sender === 'staff' ? 'Staff' : 'Assistant'}: ${t.body.replace(/\s+/g, ' ').slice(0, 600)}`).join('\n');
}

export function replyContext(b: BrandChat, toolValues: unknown[], history: Turn[]): ReplyContext {
  const al = b.allowed();
  const cents = new Set<number>(al.cents);
  for (const v of toolValues) centsIn(v, cents);
  const said = (b.known ?? []).map((k) => k.answer).join(' ');   // its figures come from the settings or an Admin
  for (const n of amountsIn(said)) cents.add(n);
  for (const t of history) if (t.meta && Array.isArray((t.meta as { cents?: unknown }).cents)) for (const n of (t.meta as { cents: number[] }).cents) cents.add(n);
  return { allowedCents: cents, allowedPercents: new Set<number>([...al.percents, ...percentsIn(said), 5, 100]), neverSay: b.neverSay ?? [], brand: b.brand, blocked: b.blocked };
}

/** A common question answered from the facts with no model call: a short message about exactly one topic. */
export function faqReply(b: BrandChat, text: string): { topic: string; reply: string } | null {
  const t = text.trim().toLowerCase();
  if (t.length > 160 || /\d{4}-\d{2}-\d{2}|\b(today|tomorrow|tonight|weekend|next week)\b/.test(t)) return null;
  const hits = (b.faqs ?? []).filter((f) => f.test.test(t));
  return hits.length === 1 ? { topic: hits[0]!.topic, reply: hits[0]!.reply() } : null;
}

/** The answer the site already has in words (an FAQ entry of the brand), or null. Used while a chat waits for a person, so a known
 *  question is answered at once. Never a model, a tool or a request; never for the visitor's own case or an escalation word. */
export function knownAnswer(b: BrandChat, input: Pick<AgentInput, 'text' | 'history'>): { topic: string; reply: string } | null {
  if (escalationFor(input.text, b.escalate) || isOwnCase(input.text)) return null;
  const faq = faqReply(b, input.text);
  const c = faq && checkReply(faq.reply, replyContext(b, [], input.history));
  return faq && c && c.ok && !saidAlready(input.history, c.text) ? { topic: faq.topic, reply: c.text } : null;
}

/** An email or a number answers our own question; a quote, a booking or a call back is the planner's: it asks who and how to reach them. */
const NOT_ITEMS = /@|\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}|\b(quote|estimate|book|booking|sign up|apply|call me|contact me|my (order|booking|request|rental))\b/i;

export async function runAgent(b: BrandChat, model: ModelCall, input: AgentInput): Promise<AgentResult> {
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  const meta: AgentResult['meta'] = { tools: [] };
  const tapped = asksShown(input.text, input.history);
  const why = tapped ? null : escalationFor(input.text, b.escalate);
  if (why) { const hold = b.hold?.[why] ?? ESCALATION_HOLD[why]; return { ok: true, usage, handoff: { reason: ESCALATION_WORDS[why], escalation: why, ...(hold ? { hold } : {}) }, meta }; }

  let again = false;   // our rules had only the answer we gave last
  const answers = [...input.history].reverse().find((t) => t.sender === 'ai');
  if (b.items && !NOT_ITEMS.test(input.text) && !isAskAbout(input.text) && !isOwnCase(input.text) && !/\bfull name\b/i.test(answers?.body ?? '')) {
    const liked = input.liked ?? [], passed = input.passed ?? [];
    const found = await b.items({ text: input.text, page: input.page, item: input.item, liked, passed }).catch(() => null);   // the list did not load: the other rules answer
    if (found && (found.cards.length || found.choices?.length)) {
      const cards = cardsFor(found.cards, liked, passed), cents = (found.cents ?? []).slice(0, 40);
      while (cards.length > 1 && new TextEncoder().encode(JSON.stringify(cards)).length > 6000) cards.pop();   // a message keeps 8 KB of extras
      const c = checkReply(!cards.length && found.cards.some((x) => passed.includes(x.id)) ? ALL_PASSED : typeof found.reply === 'function' ? found.reply(cards) : found.reply, replyContext(b, [cents.map((n) => ({ amount_cents: n }))], input.history));
      const ui: ChatUi = { ...(cards.length ? { cards } : {}), ...(found.choices?.length ? { choices: found.choices.slice(0, 6).map((x) => x.slice(0, 60)) } : {}) };
      // short above cards: the window is small and has its own box for a phone number or an email
      // the same words over the same cards are the same answer: the next step answers
      const before = (lastAnswer(input.history)?.meta as { ui?: ChatUi } | undefined)?.ui, shownIds = (u?: ChatUi) => [...(u?.cards ?? []).map((x) => x.id), ...(u?.choices ?? [])].join('|');
      if (c.ok) again = saidAlready(input.history, c.text) && shownIds(before) === shownIds(ui);
      if (c.ok && !again) return { ok: true, usage, model: 'items', reply: ui.cards ? c.text : withContactAsk(c.text, input, b.emailOnly), meta: { ...meta, ...(cents.length ? { cents } : {}), ...(ui.cards || ui.choices ? { ui } : {}) } };
    }
  }
  const faq = tapped ? null : faqReply(b, input.text);
  if (faq) {
    const c = checkReply(faq.reply, replyContext(b, [], input.history));
    if (c.ok && saidAlready(input.history, c.text)) again = true;
    else if (c.ok) return { ok: true, usage, model: 'faq', reply: withContactAsk(c.text, input, b.emailOnly), meta: { ...meta, faq: faq.topic } };
  }
  const notes: string[] = [];
  const toolValues: unknown[] = [];
  let modelName: string | undefined;
  const known = [input.name && `name ${input.name}`, input.email && `email ${input.email}`, input.phone && `phone ${input.phone}`].filter(Boolean).join(', ');
  const last = input.history[input.history.length - 1];
  const history = last && last.sender === 'visitor' && last.body.trim() === input.text.trim() ? input.history : [...input.history, { sender: 'visitor' as const, body: input.text }];
  const recent = [input.text, ...input.history.slice(-6).map((t) => t.body)].join(' ');
  const base = `FACTS:\n${b.facts({ text: recent, page: input.page, item: input.item })}\n\nThe visitor is on: ${input.page ?? 'the site'}${input.item ? ` (${input.item})` : ''}.${known ? ` Known: ${known}.` : ''}\n\nCONVERSATION:\n${transcript(history)}`;
  const system = systemFor(b);

  for (let i = 0; i < 3; i++) {
    const r = await model(system, `${base}${notes.length ? `\n\nTOOL RESULTS:\n${notes.join('\n')}` : ''}\n\nNext step (one JSON object):`);
    usage.inputTokens += r.usage?.inputTokens ?? 0; usage.outputTokens += r.usage?.outputTokens ?? 0;
    if (!r.ok) return { ok: false, usage, model: modelName, error: `${r.reason}: ${r.message}`, handoff: { reason: 'the assistant is not available' }, meta };
    modelName = r.model;
    const s = r.data;
    // asked again: the planner's question for a name is no answer either
    if (again && modelName === 'rules' && s.action === 'reply') return { ok: true, usage, model: modelName, handoff: { reason: NO_RULE }, meta };
    if (s.action === 'handoff') return { ok: true, usage, model: modelName, handoff: { reason: (s.reason || 'the assistant handed over').slice(0, 200) }, meta };
    if (s.action === 'tool') {
      const tool = s.tool ? b.tools[s.tool] : undefined;
      if (!tool || !s.tool) { notes.push(`tool ${s.tool ?? ''}: no such tool. Use one from the list.`); meta.tools.push({ name: s.tool ?? '', args: {}, ok: false }); continue; }
      const out = await tool.run(s.args ?? {});
      meta.tools.push({ name: s.tool, args: s.args ?? {}, ok: out.ok });
      if (out.values !== undefined) toolValues.push(out.values);
      notes.push(`${s.tool}: ${out.note}`);
      continue;
    }
    if (s.action === 'start_request') {
      const res = await b.lead({ name: s.name ?? input.name ?? undefined, email: s.email ?? input.email ?? undefined, phone: s.phone ?? input.phone ?? undefined, note: s.note, item: input.item ?? undefined });
      meta.tools.push({ name: 'start_request', args: {}, ok: res.ok });
      if (!res.ok) { notes.push(`start_request: missing ${res.missing ?? 'details'}. Ask the visitor for it.`); continue; }
      const first = (s.name ?? input.name ?? '').split(' ')[0];
      return { ok: true, usage, model: modelName, meta, reply: tidy(b.leadThanks?.(first || undefined, res.reference ?? '') ?? `Thanks${first ? `, ${first}` : ''}. Your request is with our team (reference ${res.reference}). A team member will contact you.`, b.brand) };
    }
    const c = checkReply(s.reply ?? '', replyContext(b, toolValues, input.history));
    // planStep (model 'rules') looks at its own lines: a question for a name may come twice in other words
    if (c.ok && modelName !== 'rules' && saidAlready(input.history, c.text)) return { ok: true, usage, model: modelName, meta, handoff: { reason: 'the assistant had only the same answer again' } };
    if (c.ok) {
      const cents = [...centsIn(toolValues)];
      return { ok: true, usage, model: modelName, reply: withContactAsk(c.text, input, b.emailOnly), meta: { ...meta, ...(cents.length ? { cents } : {}) } };
    }
    meta.refused = [...(meta.refused ?? []), c.reason];
    return { ok: true, usage, model: modelName, meta, handoff: { reason: `the assistant could not answer safely (${c.reason})` } };
  }
  return { ok: true, usage, model: modelName, meta, handoff: { reason: 'the assistant needed too many steps' } };
}
