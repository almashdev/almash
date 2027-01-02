// REQ-087 (from CarmaCars REQ-835, Dec 7): the live chat's planner in plain code. It does what the model did in runAgent: read
// the visitor's message and the conversation, then choose the next step: say a greeting or thanks, start a request once the
// visitor gave a name and a way to reach them, ask for what is missing, or hand over to a person. No model call, so a busy or
// absent model can never leave a visitor waiting. Prices still come only from a brand's tools and facts, every reply still
// passes checkReply, and a message no rule understands goes to the next step: the website's AI (site-ai.ts), the agents, then a person.
import type { AgentInput, AgentResult, BrandChat, ModelCall, Step, Turn } from './agent.ts';
import { runAgent } from './agent.ts';
import { NO_RULE, saidAlready } from './same.ts';

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const PHONE = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;
const OTHER_NUMBER = /\b(order|invoice|booking|reference|ref|tracking|serial|imei|account|card)( ?(number|no|#|id|code)\b)?[\s.:#]*(is )?\+?\(?\d{3}[\d\s().-]*/gi;
export function contactIn(text: string): { email?: string; phone?: string } {
  const e = text.match(EMAIL)?.[0];
  // the number of an order or a device is no phone number
  const p = text.replace(EMAIL, ' ').replace(OTHER_NUMBER, ' ').match(PHONE)?.[0];
  return { ...(e ? { email: e.toLowerCase() } : {}), ...(p ? { phone: p.replace(/[^\d+]/g, '') } : {}) };
}
const NAMEWORD = /^[A-Za-zÀ-ÿ'’-]{2,24}$/;
const NOT_NAME = new Set(['yes', 'no', 'ok', 'okay', 'sure', 'thanks', 'thank', 'hello', 'hi', 'hey', 'please', 'tomorrow', 'today', 'call', 'text', 'reach', 'use', 'here', 'its', 'me', 'it', 'you', 'send', 'the', 'that', 'this', 'mail', 'write', 'contact', 'my', 'any', 'still', 'not', 'yet', 'best', 'way', 'booking', 'order', 'account', 'manager', 'for', 'to', 'in', 'at', 'on', 'of', 'a', 'an', 'is', 'are', 'there', 'what', 'when', 'how', 'who', 'why', 'update', 'news', 'nothing', 'never', 'later', 'good', 'great', 'sounds', 'very', 'see', 'got', 'waiting', 'nobody', 'anyone', 'someone', 'office', 'home', 'work', 'quote', 'request']);
// "I am interested in ...", "I'm looking for ..." say what is wanted, not who asks: only for the first word after "I am"
const NOT_AFTER_IAM = new Set(['interested', 'looking', 'searching', 'trying', 'hoping', 'wondering', 'asking', 'calling', 'writing', 'planning', 'thinking', 'moving', 'going', 'having', 'getting', 'not', 'just', 'still', 'also', 'very', 'really', 'new', 'here', 'in', 'at', 'from', 'on', 'for', 'with', 'about', 'the', 'ready', 'happy', 'sorry', 'unable', 'available', 'located', 'based', 'free']);
/** Words that are no name; a capital makes a surname of some (David On). */
const noName = (w: string, i: number) => NOT_NAME.has(w.toLowerCase()) && !(i > 0 && /^(On|An|To|In|See|Good|Best|Way|Home|Work)$/.test(w));
/** A full name: "my name is Maya Chen", "I'm Maya Chen", or a bare "Maya Chen" when the assistant just asked for the name. */
export function nameIn(text: string, asked: boolean): string | undefined {
  const t = text.replace(EMAIL, ' , ').replace(PHONE, ' , ').replace(/\s+/g, ' ').trim();
  const m = t.match(/\b(?:my name is|name is|name's|i am|i'm|im|this is)\s+([A-Za-zÀ-ÿ'’-]+(?:\s+[A-Za-zÀ-ÿ'’-]+){0,2})/i)
    ?? t.match(/\bname\s*[:\-]\s*([A-Za-zÀ-ÿ'’-]+(?:\s+[A-Za-zÀ-ÿ'’-]+){0,2})/i);
  if (m && /^(i am|i'm|im)\b/i.test(m[0]) && NOT_AFTER_IAM.has(m[1]!.split(' ')[0]!.toLowerCase())) return undefined;
  // a bare name is a whole part of the answer: "Maya Chen, maya@example.test", never the first words of a sentence
  if (!m) {
    const bare = asked ? t.split(/[,.;:!?\n]+/).map((x) => x.split(' ').filter((w) => w && !/^(and|my|email|phone|number|is|thanks|please)$/i.test(w))).find((ws) => ws.length > 1 && ws.length < 4 && ws.every((w, i) => NAMEWORD.test(w) && !noName(w, i))) : undefined;
    return bare?.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');
  }
  const cand = m[1]!;
  const cut: string[] = [];
  for (const w of cand.split(' ').filter(Boolean).filter((x) => !/^(and|my|email|phone|number|is)$/i.test(x))) { if (!NAMEWORD.test(w) || noName(w, cut.length) || (cut.length && /^(in|at|from|on|for|with|about|the)$/.test(w))) break; cut.push(w); }
  if (!cut.length || cut.length > 3) return undefined;
  return cut.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ');
}

const WANTS = /\b(quote|estimate|book|booking|sign me up|sign up|get started|apply|interested|call me back|contact me|reach me|send me|i want|i need|i'd like|looking for|can you help)\b/i;
const YES = /^(yes|yeah|yep|yup|sure|ok|okay|please|go ahead|do it|sounds good|that works|perfect)\b/i;
// "Do I need to be home?" asks something, although it holds "I need": an answer comes before our own questions (site-ai.ts)
const QUESTION = /\?|^(so |and |hi,? |hello,? |hey,? )?(do|does|did|can|could|is|are|will|would|should|what|how|which|when|where|who|why|if)\b/i;
const ASKS_FOR_IT = /\b(can|could|may|will|would) (i|we|you|someone|somebody|anyone) (please )?(get|have|book|request|order|send|give|call|email|come|help|make|do|write|prepare|tell me (how much|the price))\b|\b(possible|able|like|want|need|how do i|can i) to (get|book|order|request|have|hire|reserve)\b|\b(sign me up|get started|call me back|contact me|reach me|send me)\b/i;
// "Looking for window cleaning. Do you do Oakville?", "I need help moving, is Friday ok?": a request with a question beside it stays a request
/** A question that is a wish: "Can I get a quote?" "Can we get in before noon?" asks something. */
export const asksForIt = (text: string): boolean => ASKS_FOR_IT.test(text) && !/\b(get|have|come|make) (in|into|it|them|this|that|there|here|to|by|inside|done|ready)\b/i.test(text);
const TELL_ME = /\b(want|need|like|looking|wanted) (to )?(know|ask|understand|check|see|find out|be sure)\b/i;
const STARTS_WITH_A_WISH = /^((hi|hello|hey|good (morning|afternoon|evening))( there)?[ ,!]*)?((i|we)( am| are|'m|'re|'d| would| really| also)* )?(need|want|like|looking for|interested)\b/i;
const wishBeside = (text: string) => text.split(/(?<=[.!?;,\n])\s*/).some((c) => WANTS.test(c) && !TELL_ME.test(c) && (STARTS_WITH_A_WISH.test(c.trim()) || !QUESTION.test(c.trim())));
/** A question that the planner would take for a request, because of one of its words. */
export function isLooseQuestion(input: AgentInput): boolean {
  const last = lastAi(input.history)?.body ?? '';
  return WANTS.test(input.text) && QUESTION.test(input.text.trim()) && !ASKS_FOR_IT.test(input.text) && !wishBeside(input.text) && !/\b(full name|your name|email|phone number|best phone)\b/i.test(last) && !contactIn(input.text).email && !contactIn(input.text).phone;
}

/** Our last line really asked for a detail. A line that only holds the word ("We email you a proof") is no question. */
export const asksFor = (body: string) => body.split(/(?<=[.?!])\s/).some((x) => /\b(full name|your name|email|phone number|best phone)\b/i.test(x) && /\?$|\b(need|leave|share|send me|give me|tell me|type|add)\b/i.test(x));
const THANKS = /^((ok|okay|great|cool|perfect|no|alright),? )?(thanks|thank you|thx|ty|bye|goodbye|that'?s all|that is all|all good)\b/i;
const GREET = /^(hi|hello|hey|hiya|good (morning|afternoon|evening)|yo|salam|assalam\S*|as-?salam\S*)\b[\s!.,?]*$/i;

export const lastAi = (history: Turn[]) => [...history].reverse().find((t) => t.sender === 'ai' && !(t.meta as { greeting?: boolean } | undefined)?.greeting);

/** What the conversation has told us: the visitor's name and contact, from every visitor message so far. */
export function slotsOf(input: AgentInput): { name?: string; email?: string; phone?: string } {
  const visitor = input.history.filter((t) => t.sender === 'visitor').map((t) => t.body);
  const last = visitor[visitor.length - 1];
  const texts = last !== undefined && last.trim() === input.text.trim() ? visitor : [...visitor, input.text];
  const s: { name?: string; email?: string; phone?: string } = {};
  const replies = input.history.filter((t) => t.sender !== 'visitor');
  texts.forEach((body, i) => {
    const c = contactIn(body);
    if (c.email) s.email = c.email;
    if (c.phone) s.phone = c.phone;
    const prev = i === texts.length - 1 ? lastAi(input.history)?.body ?? '' : replies[i - 1]?.body ?? '';
    const n = nameIn(body, /\b(full name|your name)\b/i.test(prev));
    if (n) s.name = n;
  });
  return { name: s.name ?? input.name ?? undefined, email: s.email ?? input.email ?? undefined, phone: s.phone ?? input.phone ?? undefined };
}

const words = (m: string[]) => (m.length > 1 ? `${m.slice(0, -1).join(', ')} and ${m[m.length - 1]}` : m[0]!);

/** The next step for one visitor message. `faqs` already ran in runAgent, so a question they answer never reaches here. */
export function planStep(input: AgentInput, emailOnly = false): Step {
  const text = input.text.trim();
  const slots = slotsOf(input);
  const lastBody = lastAi(input.history)?.body ?? '';
  const asked = asksFor(lastBody);
  const offered = /\b(start a request|send a request|have our team)\b/i.test(lastBody);
  const wants = WANTS.test(text) || (offered && YES.test(text));
  if (wants || asked || (offered && (slots.email || slots.phone))) {
    const missing: string[] = [];
    if (!slots.name) missing.push('your full name');
    if (!slots.email && (emailOnly || !slots.phone)) missing.push(emailOnly ? 'your email' : 'your email or phone number');
    if (!missing.length) {
      const said = input.history.filter((t) => t.sender === 'visitor').map((t) => t.body).concat(text).join(' / ');
      return { action: 'start_request', name: slots.name, email: slots.email, phone: slots.phone, note: said.slice(0, 600) };
    }
    // the same line twice helps nobody: the message goes on, like one no rule understands
    const ask = `Happy to pass this to our team. I still need ${words(missing)}.`;
    if (!saidAlready(input.history, ask, true)) return { action: 'reply', reply: ask };
    return { action: 'handoff', reason: NO_RULE };
  }
  const small = (reply: string): Step => ({ action: 'reply', reply: saidAlready(input.history, reply, true) ? 'I am here. Ask me a question, or tap Talk to a person.' : reply });
  if (THANKS.test(text)) return small('You are welcome. Ask here any time.');
  if (GREET.test(text)) return small('Hello! Ask me a question, or tell me what you need and I will pass it to our team.');
  return { action: 'handoff', reason: NO_RULE };
}

/** The agent's ModelCall for one turn: plans from the input, ignores the prompt text. No network, no model. */
export function rulesModel(input: AgentInput, emailOnly = false): ModelCall {
  return async () => ({ ok: true, data: planStep(input, emailOnly), usage: { inputTokens: 0, outputTokens: 0 }, model: 'rules' });
}

/** One chat turn in plain code: escalation words, FAQ entries, then the planner. */
export const rulesAgent = (b: BrandChat, input: AgentInput): Promise<AgentResult> => runAgent(b, rulesModel(input, b.emailOnly), input);
