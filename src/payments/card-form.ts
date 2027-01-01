import { withoutIds } from './refusal.ts';

// What a card form reports when it fails (REQ-112, reference platform REQ-1271): before, a form that did not open left no
// trace, and the server only saw payments nobody tried. Pure, unit tested; the browser side is airwallex-browser.ts.

/** The text for the site's error list, or null when nothing failed: the bank declined the card or the card was typed
 *  wrong, which the person sees in the form and answers with another card. */
export function cardFormFault(what: string, detail?: unknown): string | null {
  const err = (detail as { error?: unknown } | null | undefined)?.error ?? detail;
  const x = (err ?? {}) as { code?: unknown; message?: unknown };
  const d = typeof err === 'string' ? err : [x.code, x.message].filter((v) => typeof v === 'string' && v).join(' ');
  if (!/client.?secret/i.test(d) && /declin|insufficient|fraud|\brisk|authorization_failed|authentication.{0,12}fail|(expired|invalid|incorrect|wrong|stolen|lost|unsupported).{0,12}(card|cvc|cvv|number|expiry)|card.{0,20}(expired|invalid|incorrect|not.support)|\bcv[cv]\b/i.test(d)) return null;
  return withoutIds(`card form: ${what}${d ? `: ${d}` : ''}`).slice(0, 300);
}
