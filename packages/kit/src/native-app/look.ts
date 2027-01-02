// Small choices about how a view document is drawn (rn/Blocks.tsx, rn/ViewScreen.tsx). Pure, no React Native.
import type { Act, Block, To, ViewDoc } from './view';

/** Above this text size two buttons no longer fit on one line. */
export const LARGE_TEXT = 1.3;
/** Longest label that sits on one line in half of a 375 point screen, up to LARGE_TEXT. */
const SHORT = 12;
// a button that destroys something keeps a line of its own, away from a slip of the thumb
const short = (b: Block | undefined): boolean => b?.t === 'button' && b.act?.kind !== 'danger' && b.label.length <= SHORT;

/** The blocks in the lines they are drawn on: two short buttons that follow each other share one, everything else has its own. */
export function buttonRows(blocks: readonly Block[], oneUp = false): Block[][] {
  const rows: Block[][] = [];
  for (let i = 0; i < blocks.length; i++) {
    if (!oneUp && short(blocks[i]) && short(blocks[i + 1])) rows.push([blocks[i]!, blocks[++i]!]);
    else rows.push([blocks[i]!]);
  }
  return rows;
}

// the first that fits wins: money before people, so "Owed by clients" is money
const ICONS = [
  ['money', /\$|money|paid|unpaid|payment|payout|pay\b|owed|owing|balance|revenue|earn|invoice|deposit|refund|spend|spent/],
  ['chat', /chat|message|\btexts?\b|repl(y|ies)/],
  ['mail', /e-?mail|\bmail\b|inbox/],
  ['phone', /\bcalls?\b/],
  ['bell', /alert|notice|notification/],
  ['tasks', /to ?dos?\b|tasks?\b|approv|waiting|pending|review/],
  ['people', /people|person|client|customer|visitor|\bleads?\b|staff|team|member|guest|owner|distributor|supplier|crew|applicant/],
  ['cart', /order|cart/],
  ['calendar', /book|visit|today|tomorrow|week|month|\bdays?\b|\bjobs?\b|stay|\bruns?\b|\btrips?\b|schedule|upcoming|\bdates?\b/],
  ['file', /document|\bfiles?\b|quote|agreement|contract|report/],
  ['search', /found|match|result/],
] as const;
/** The icon for a tile or an empty state, from its own words. */
export function iconFor<F extends 'chart' | 'folder'>(words: string, otherwise: F): (typeof ICONS)[number][0] | F {
  const w = words.toLowerCase();
  return ICONS.find(([, re]) => re.test(w))?.[0] ?? otherwise;
}

/** A label that starts something, as against Filter, Sort or Export. */
const STARTS = /^(new|add|book|request|create|start|post|invite|upload|list)\b/i;
/** What an empty page offers to do: its main bar button, else its first pull action, each only when its label makes something. Nothing when the page already has a button. */
export function nextAction(doc: Pick<ViewDoc, 'blocks' | 'bar' | 'pull'>): { label: string; to?: To; act?: Act } | undefined {
  if (doc.blocks.some((b) => b.t === 'button')) return undefined;
  const makes = (a: { label: string; to?: To; act?: Act }) => STARTS.test(a.label) && !!(a.to || a.act);
  return doc.bar?.find((b) => b.key === 'primary' && makes(b)) ?? doc.pull?.find(makes);
}
