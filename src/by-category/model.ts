import type { Block, Item } from '../native-app/view.ts';

/** One kind of thing a customer can book or buy without choosing the exact one: "T-shirt", "Window cleaning", "1 bedroom".
 *  The brand's database answers the list (app.kinds(), sql/by-category.sql.tmpl), so the site, the app and staff see the same. */
export type Kind = {
  code: string; label: string;
  /** false: nothing of this kind can be sold now. It is shown as such and never as something to press. */
  open: boolean;
  /** the lowest price of the kind in cents, or null when the price is confirmed first */
  from_cents: number | null;
  /** what the price is for, with its leading word: "a night", "each" */
  per?: string;
  /** one short line: what we pick for them */
  line?: string;
  /** where pressing it goes: the page or form with the kind already chosen */
  href: string;
};

/** What the brand says. Every word a customer reads is the brand's own. */
export type KindWords = { /** no price yet */ ask: string; /** nothing of the kind */ none: string };
export const KIND_WORDS: KindWords = { ask: 'We confirm the price first', none: 'Nothing available right now' };

/** Whole dollars without cents, else with both digits. */
const money = (cents: number): string => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** The price line under a kind. Never a price for a kind that cannot be sold. */
export const kindLine = (k: Kind, w: KindWords = KIND_WORDS): string => (!k.open ? w.none : k.from_cents === null ? w.ask : `From ${money(k.from_cents)}${k.per ? ` ${k.per}` : ''}`);

/** The list as an app block. A kind that cannot be sold has no link, so a tap does nothing. */
export function kindBlock(kinds: readonly Kind[], title: string, w: KindWords = KIND_WORDS): Block {
  return { t: 'list', title, items: kinds.map((k): Item => ({ id: `kind-${k.code}`, title: k.label, detail: [k.open ? k.line : '', kindLine(k, w)].filter(Boolean).join('. '), ...(k.open ? { to: k.href } : {}) })) };
}
