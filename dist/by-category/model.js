export const KIND_WORDS = { ask: 'We confirm the price first', none: 'Nothing available right now' };
/** Whole dollars without cents, else with both digits. */
const money = (cents) => `$${(cents / 100).toLocaleString('en-CA', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** The price line under a kind. Never a price for a kind that cannot be sold. */
export const kindLine = (k, w = KIND_WORDS) => (!k.open ? w.none : k.from_cents === null ? w.ask : `From ${money(k.from_cents)}${k.per ? ` ${k.per}` : ''}`);
/** The list as an app block. A kind that cannot be sold has no link, so a tap does nothing. */
export function kindBlock(kinds, title, w = KIND_WORDS) {
    return { t: 'list', title, items: kinds.map((k) => ({ id: `kind-${k.code}`, title: k.label, detail: [k.open ? k.line : '', kindLine(k, w)].filter(Boolean).join('. '), ...(k.open ? { to: k.href } : {}) })) };
}
