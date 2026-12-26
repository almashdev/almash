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
/** What "Ask about this" says for the visitor. The planner reads it as a wish and asks for a name and a way to answer. */
export const askAbout = (c: Pick<ChatCard, 'name'>): string => `I am interested in ${c.name}.`;
export const isAskAbout = (text: string): boolean => /^I am interested in .+\.$/.test(text.trim());
/** The visitor tapped "Ask about this" on a card of this chat: a name like "Tennis court net" is an item, not a complaint. */
export const asksShown = (text: string, history: ReadonlyArray<{ meta?: unknown }>): boolean =>
  isAskAbout(text) && history.some((t) => ((t.meta as { ui?: ChatUi } | null | undefined)?.ui?.cards ?? []).some((c) => askAbout(c) === text.trim()));

const path = (v: string | undefined, max: number): string | undefined => (v && v.length <= max && /^\/(?!\/)[^\s"'<>\\]*$/.test(v) ? v : undefined);
/** The cards worth showing: none the visitor turned down, the liked ones first, at most four, only addresses of this site. */
export function cardsFor(cards: readonly ChatCard[], liked: readonly string[] = [], passed: readonly string[] = []): ChatCard[] {
  return cards.filter((c) => c.id && c.name && c.id.length <= 120 && !passed.includes(c.id))
    .sort((a, b) => Number(liked.includes(b.id)) - Number(liked.includes(a.id))).slice(0, MAX_CARDS)
    .map((c) => ({ id: c.id, name: c.name.slice(0, 120), ...(c.meta ? { meta: c.meta.slice(0, 120) } : {}), ...(c.price ? { price: c.price.slice(0, 60) } : {}),
      ...(path(c.photo, 400) ? { photo: c.photo } : {}), ...(path(c.href?.replace(/[?#].*$/, ''), 300) ? { href: c.href!.replace(/[?#].*$/, '') } : {}) }));
}
export const ALL_PASSED = 'You said no to everything I found for that. Tap Undo on a card, or tell me what else you need.';
