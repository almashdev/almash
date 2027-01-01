// A message can hold more than one question ("can I rent a tent, and what if it rains?"). An answer to one of them is no answer to the
// other: the steps of the chat (site-ai.ts) look at each question by itself. Pure.

const ASKS = String.raw`(?:what|how|when|where|who|which|why|can|could|do|does|did|is|are|am|will|would|should|may|have|has)`;
const OPENS = new RegExp(String.raw`^(?:(?:so|and|but|or|also|then|plus|hi|hello|hey|ok|okay|please)\b[\s,]*)*(?:if\b[^?]*\?|${ASKS}\b)`, 'i');
const NEXT = new RegExp(String.raw`\s*[,;:]\s+(?=${ASKS}\b)|[\s,]+(?:and|but|or|also|plus)\s+(?:also\s+)?(?=(?:what|how|when|where|who|which|why)\b|(?:can|could|do|does|did|is|are|will|would|should|may)\s+(?:i|we|you|they|it|he|she|there|this|that|the|a|an|my|our|your|one|someone|anyone)\b)`, 'i');
/** The end of a sentence, never the point of a short form. */
const ENDS = /(?<=[.!?])(?<!\b(?:e\.g|i\.e|ft|vs|approx|st|mr|mrs|ms|dr)\.)\s+|\n+/i;
/** A tag at the end of a sentence asks nothing. */
const TAG = /^\W*(ok|okay|right|yes|no|yeah|really|sure|hello|hi|hey|correct|thanks|please)\W*$/i;
const tight = (t: string) => t.replace(/[^\S\n]+/g, ' ');
/** The longest message a visitor can send, and the longest answer a chat of our sites stores with room for a line under it. */
const LONGEST = 2000, ANSWER = 1800;

/** The questions of a message, each in the visitor's own words. A sentence that only tells something is none of them. */
export function questionsIn(text: string): string[] {
  const out: string[] = [];
  for (const sentence of tight(text.slice(0, 20_000)).split(ENDS)) {
    const ends = /\?\s*$/.test(sentence), cut = sentence.split(NEXT).map((x) => x.trim()).filter(Boolean);
    cut.forEach((x, i) => {
      const asks = OPENS.test(x) && (ends || i > 0 || cut.length > 1 || /^\W*(?:what|how|when|where|who|which|why|can|could|do|does|did|is|are|will|would|should)\b/i.test(x));
      if ((asks || (ends && i === cut.length - 1)) && /\p{L}{2}/u.test(x) && !TAG.test(x)) out.push(x.replace(/[,;:\s]+$/, ''));
    });
  }
  return [...new Set(out)];
}
/** What the message tells beside its questions. */
export const toldBeside = (text: string, questions: readonly string[]): string =>
  questions.reduce((t, q) => t.replace(q, ' '), tight(text)).replace(/\b(hi|hello|hey|thanks|thank you|please|and|so|but|or)\b|[^\p{L}\d]+/giu, ' ').trim();
/** For a site with its own chat code. `one` answers one question (`whole` is the message it stands in) or gives null. The answers stand one
 *  under the other; `open` holds the questions nobody answered yet: with any of them the chat goes on to an agent, under the reply. */
export async function answerEach(text: string, one: (question: string, whole: string) => Promise<string | null> | string | null): Promise<{ reply: string | null; open: string[] }> {
  if (text.length > LONGEST) return { reply: null, open: [text.slice(0, LONGEST)] };
  const asked = questionsIn(text), beside = toldBeside(text, asked).split(' ').length > 2;
  if (asked.length < 2) {
    const reply = await one(text, text), q = asked[0];
    // "We have a dog. Which place would you suggest?": an answer about the dog is no answer to the question
    return { reply, open: !reply ? [text] : q && beside && !(await one(q, text)) ? [q] : [] };
  }
  const said: string[] = [], open: string[] = [];
  for (const q of asked) { const a = await one(q, text); if (a && [...said, a].join('\n\n').length <= ANSWER) said.push(a); else open.push(q); }
  return { reply: said.length ? [...new Set(said)].join('\n\n') : null, open };
}
