// REQ-150: the chat never gives the same answer twice in a row. A visitor who asks again did not get what they needed, so the
// next step answers (the website's AI, an agent, a person). Opening words ("Good question.", "Sure,") and the lines we put under
// an answer do not make it a new one.
import type { Turn } from './agent.ts';

/** What rules.ts says when no rule of the code has an answer: the next step is open. */
export const NO_RULE = 'no rule matched the question';
export const CONTACT_ASK = 'In case we get cut off, what is the best phone number or email to reach you?';
export const EMAIL_ASK = 'In case we get cut off, what is the best email to reach you?';
/** Ends the site's own answer in a chat that still waits for a person. */
export const WAITING_TAIL = 'A team member will still get back to you.';

const OPENER = /^(?:(?:(?:good|great) (?:question|pick|choice)|(?:happy|glad) to help|sure(?: thing)?|great|of course|absolutely|certainly|no problem|no worries|thanks|thank you|yes|hi|hello|got it|okay|ok|perfect|sorry)\s*[.,!:]+\s*)+/i;
const start = (s: string) => [CONTACT_ASK, EMAIL_ASK, WAITING_TAIL].reduce((t, x) => t.replace(x, ' '), s).trim().replace(OPENER, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FACT = /^(?:\p{L}*\d[\p{L}\p{N}]*|am|pm|noon|midnight|today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekdays?|weekends?|jan(?:uary)?|feb(?:ruary)?|march|april|may|june|july|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/u;
const said = (s: string) => s.split(' ').filter((w) => FACT.test(w)).join(' ');
/** The same answer, whatever its opening words: the first 60 letters and every figure, date and day in all of it, or with `whole` each letter. */
export const sameAnswer = (a: string, b: string, whole = false): boolean => { const x = start(a), y = start(b); return x !== '' && (whole ? x === y : x.slice(0, 60) === y.slice(0, 60) && said(x) === said(y)); };

/** Our last answer in this conversation: no greeting, and no line that only says a person is coming. */
export const lastAnswer = (history: readonly Turn[]): Turn | undefined => [...history].reverse().find((t) => { const m = t.meta as { greeting?: boolean; handoff?: boolean } | undefined; return t.sender === 'ai' && !m?.greeting && !m?.handoff; });
/** Our last answer already said this. An answer to two questions has two parts: each of them counts. */
export function saidAlready(history: readonly Turn[], reply: string, whole = false): boolean {
  const last = lastAnswer(history)?.body;
  if (!last) return false;
  const before = [last, ...last.split(/\n{2,}/)];
  return before.some((x) => sameAnswer(x, reply, whole)) || (/\n{2,}/.test(reply) && reply.split(/\n{2,}/).every((p) => !start(p) || before.some((x) => sameAnswer(x, p, whole))));
}
