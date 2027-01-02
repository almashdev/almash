// What a person does on a page of the website, as far as a question of an agent has to wait for it. Apart from AskScreen so that it is tested without a browser.
import type { AskBusy } from './model.ts';

/** A signature box, the signing steps, a handover or a payment on the page. A business adds its own with `holds`, or puts data-ask-hold on the page. */
export const ASK_HOLDS = '.sd-pad, [data-testid="sign-pad"], [data-testid="esign-flow"], [data-ask-hold], [data-testid="airwallex-dialog"], .StripeElement, [data-pay-hold]';
/** A message that something failed, or a save that runs: reading or waiting for it comes first. data-ask-busy: a page's own. */
export const ASK_WAITS = '.pill[data-tone="error"]:not(.is-out), .pill[data-tone="loading"]:not(.is-out), button[aria-busy="true"], form[aria-busy="true"], [data-ask-busy]';

interface Spot { tagName: string; type?: string; isContentEditable?: boolean }
interface Page { querySelector(s: string): unknown; querySelectorAll(s: string): ArrayLike<unknown>; activeElement: unknown }
interface Self { open: boolean; contains(x: never): boolean }

/** Something typed but not sent, a field of a payment or a map in a frame, a window of the page, a save, an error, or a call: the question waits in one
 *  line. `hold`: out of sight. `typed`: an answer being typed on the question's own page, which is never taken away. */
export function busyNow(page: Page, self: Self | null, s: { typed: boolean; holds: string; onCall: boolean }): AskBusy {
  if (!s.typed && page.querySelector(s.holds)) return 'hold';
  if (s.onCall) return true;
  if (Array.from(page.querySelectorAll('dialog[open]')).some((d) => d !== self)) return true;
  if (!self?.open && page.querySelector(ASK_WAITS)) return true; // once it is on the screen, a line of the page below does not take it away
  const a = page.activeElement as Spot | null;
  if (!a || self?.contains(a as never)) return false;
  // what is typed inside a frame cannot be seen from here
  return ['IFRAME', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a.isContentEditable === true || (a.tagName === 'INPUT' && !['button', 'submit', 'checkbox', 'radio'].includes(a.type ?? 'text'));
}
