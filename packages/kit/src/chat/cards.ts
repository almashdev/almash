// What the assistant shows under an answer: items as cards with "I like it" and "Not for me", and choices as buttons. The words of the
// answer stay complete without them (staff, transcripts, emails). Pure: the website, the app and the server read this file.

export interface ChatCard {
  /** The item's own id or slug: what a like is kept under. */ id: string;
  name: string;
  /** One short line: what it is, where it is. */ meta?: string;
  /** Ready words, from the database: "$40 a day". */ price?: string;
  /** A picture on this site. */ photo?: string;
  /** The item's page on this site, a path. */ href?: string;
}
export interface ChatUi { cards?: ChatCard[]; choices?: string[] }
export const CARD = { like: 'I like it', liked: 'Liked', pass: 'Not for me', passed: 'left out', undo: 'Undo', view: 'View', ask: 'Ask about this' };
export const MAX_CARDS = 4;
/** The ids this chat liked and turned down. */
export type Tastes = { liked: string[]; passed: string[] };
export const tasteOf = (t: Tastes | null, id: string): boolean | null => (t?.liked.includes(id) ? true : t?.passed.includes(id) ? false : null);
export const setTaste = (t: Tastes | null, id: string, v: boolean | null): Tastes => ({
  liked: [...(t?.liked ?? []).filter((x) => x !== id), ...(v === true ? [id] : [])], passed: [...(t?.passed ?? []).filter((x) => x !== id), ...(v === false ? [id] : [])] });
/** The buttons to show now: those of the newest message only (an older question is answered already), or the greeting's in an empty chat. */
export const choicesNow = (msgs: ReadonlyArray<{ sender: string; ui?: ChatUi | null }>, status: string, hello?: string[] | null): string[] => {
  const newest = msgs.at(-1);
  return !newest ? hello ?? [] : status === 'closed' || newest.sender === 'visitor' ? [] : newest.ui?.choices ?? [];
};
/** What "Ask about this" says for the visitor. The planner reads it as a wish and asks for a name and a way to answer. */
export const askAbout = (c: Pick<ChatCard, 'name'>): string => `I am interested in ${c.name}.`;
export const isAskAbout = (text: string): boolean => /^I am interested in .+\.$/.test(text.trim());
/** The visitor tapped "Ask about this" on a card of this chat: a name like "Tennis court net" is an item, not a complaint. */
export const asksShown = (text: string, history: ReadonlyArray<{ meta?: unknown }>): boolean =>
  isAskAbout(text) && history.some((t) => ((t.meta as { ui?: ChatUi } | null | undefined)?.ui?.cards ?? []).some((c) => askAbout(c) === text.trim()));

const path = (v: string | undefined, max: number): string | undefined => (v && v.length <= max && /^\/(?!\/)[^\s"'<>\\]*$/.test(v) ? v : undefined);
/** Cut at a word, and it shows. */
const short = (s: string, max = 90): string => (s.length <= max ? s : `${s.slice(0, max - 2).replace(/[\s,.;:]+\S*$/, '')}...`);
/** The cards worth showing: none the visitor turned down, the liked ones first, at most four, only addresses of this site. */
export function cardsFor(cards: readonly ChatCard[], liked: readonly string[] = [], passed: readonly string[] = []): ChatCard[] {
  return cards.filter((c) => c.id && c.name && c.id.length <= 120 && !passed.includes(c.id))
    .sort((a, b) => Number(liked.includes(b.id)) - Number(liked.includes(a.id))).slice(0, MAX_CARDS)
    .map((c) => ({ id: c.id, name: c.name.slice(0, 120), ...(c.meta ? { meta: short(c.meta) } : {}), ...(c.price ? { price: c.price.slice(0, 60) } : {}),
      ...(path(c.photo, 400) ? { photo: c.photo } : {}), ...(path(c.href?.replace(/[?#].*$/, ''), 300) ? { href: c.href!.replace(/[?#].*$/, '') } : {}) }));
}
export const ALL_PASSED = 'You said no to everything I found for that. Tap Undo on a card, or tell me what else you need.';

// Words of a question that name no item, so what is left is what to look for.
const FILLER = new Set(('a an the i me my we you your u is are am be do does did can could would will have has had got get any some of for to in on at with and or by near around it its this that these those there here '
  + 'what which who how much many show see find list look looking search browse need want like rent renting rental rentals hire buy buying offer offers available please hi hello hey just day days week weekend month price prices cost costs '
  + 'kind kinds type types sort thing things stuff item items something anything everything all more other else one ones service services product products option options').split(' '));
const BROWSE = /\b(show me|find|looking for|look for|searching for|browse|i (need|want)|i'?d like|do you [a-z]+|have you got|got any|any|available|what (can (i|we) (rent|buy|get|order|choose|book)|(can|do) you|kind|kinds|sort|type|types|services|products|items|areas|else)|which|rent|hire|buy)\b/i;
const OTHER = /^\W*(how (long|do|does|can|soon|fast|is)|why|when|what (if|happens|about)|where (is|are|do) (my|you)|can i (cancel|change|pay|return)|do i (need|have)|is there (a|an) (fee|deposit|minimum))\b/i;
/** About the visit, the order or the business, never a wish to look at items: the FAQ or a person answers. */
const NOT_BROWSE = /\b(thanks?|thank you|thx|good (morning|afternoon|evening|night)|bye|goodbye|cancel\w*|re-?schedul\w*|refund\w*|money back|complain\w*|problem|issue|broken|damaged?|late|includ\w+|insur\w+|deposit|policy|polic(y|ies)|terms|warranty|guarantee\w*|hours|(are|is|when)\b.{0,14}\bopen|open (today|now|on|late)|closed|phone number|by phone|email|address|contact|person|human|someone|agent|manager|pay|payment|paid|credit cards?|e-?transfer|cash|jobs?|careers?|hiring|account|password|log ?in|sign ?in|discount|coupon|promo)\b/i;
/** "What do you have?" names nothing: every item is the answer only when it asks to be shown some. */
const SHOW_ALL = /\b(what|which|show|list|browse|see|anything|something|options?)\b/i;
const single = (w: string): string => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
/** What the visitor wants to look at: the words that name it ([] for "what do you have?"), or null when the message asks for no items.
 *  A bare name of up to four words ("party tent") counts. A how, why or when question does not: the FAQ and the team answer those. */
export function browseWords(text: string): string[] | null {
  const t = text.trim();
  if (!t || t.length > 200 || OTHER.test(t) || NOT_BROWSE.test(t)) return null;
  const all = t.toLowerCase().match(/[\p{L}\d][\p{L}\d'’-]*/gu) ?? [];
  const words = all.filter((w) => !FILLER.has(w)).map(single);
  if (BROWSE.test(t)) return words.length || SHOW_ALL.test(t) ? words : null;
  return words.length && all.length <= 4 && !/\?$/.test(t) ? words : null;
}
/** The rows of a short list (services, areas) that share a word with the question, the most shared first; `of` gives a row's own words.
 *  None when the best row knows less than half of a longer question ("do you take down wasp nests before you wash the siding?"): cards
 *  would not answer it, so the site's AI or an agent does. */
export function matching<T>(rows: readonly T[], words: readonly string[], of: (row: T) => string): T[] {
  const scored = rows.map((row) => { const own = new Set((of(row).toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map(single)); return { row, n: words.filter((w) => own.has(w)).length }; });
  const best = Math.max(0, ...scored.map((s) => s.n));
  if (words.length > 3 && best * 2 < words.length) return [];
  return scored.filter((s) => s.n > 0).sort((a, b) => b.n - a.n).map((s) => s.row);
}
