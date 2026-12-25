import { dropInLapsed, readDropInToken, type DropInToken } from './airwallex-token.ts';
import { cardFormFault } from './card-form.ts';
import type { CardTrouble } from './refusal.ts';

// The browser side of Airwallex's Drop-in element (REQ-064, ported from CarmaCars REQ-741): card, Apple Pay and Google Pay
// in Airwallex's own frames, in a dialog that opens when the person presses Pay, so the card number never touches the
// business's pages. The business's confirm route (airwallex-routes.ts) reads the payment again from Airwallex before
// anything is recorded. Browser only: import it from a client component.

interface AwxElement { mount(id: string | HTMLElement): void; destroy?(): void; on(e: string, h: (ev: { detail?: Record<string, unknown> }) => void): void }
declare global {
  interface Window { AirwallexComponentsSDK?: { init(o: Record<string, unknown>): Promise<unknown>; createElement(type: 'dropIn', o: Record<string, unknown>): Promise<AwxElement> } }
}

export const AIRWALLEX_JS = 'https://static.airwallex.com/components/sdk/v1/index.js';
let loading: Promise<void> | null = null;
let inited: string | null = null;

export function loadAirwallex(env: DropInToken['env']): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = AIRWALLEX_JS;
    const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
    if (nonce) s.nonce = nonce;
    s.onload = () => { if (window.AirwallexComponentsSDK) resolve(); else { loading = null; reject(new Error('the script loaded without its SDK')); } };
    s.onerror = () => { loading = null; reject(new Error('the script was blocked or offline')); };
    document.head.appendChild(s);
  });
  return loading.then(async () => {
    if (inited === env) return;
    await window.AirwallexComponentsSDK!.init({ env, enabledElements: ['payments'], locale: 'en' });
    inited = env;
  });
}

export interface AirwallexLook {
  /** The brand name in the wallet sheets and the dialog note. */
  brand: string;
  /** The brand's main colour, as #RRGGBB. */
  color: string;
  /** Card only (no Apple Pay or Google Pay), e.g. credit coverage that needs the physical card. */
  cardOnly?: boolean;
  /** Where the business confirms the payment on its server. */
  confirmPath?: string;
  /** Where the site takes browser errors (default /api/client-error). A card form that fails to open or finish is posted
   *  there as {message: 'card form: ...', path}, at most 5 a page. */
  reportPath?: string;
  /** The card form did not open for this person: the business tells its staff (refusal.ts cardTroubleAlert). Once a page for
   *  each kind; never for a declined card. */
  onTrouble?: (what: CardTrouble) => unknown;
  /** Loads the page's card form again (default: the page itself). */
  reload?: () => void;
}
export interface AirwallexResult { ok: boolean; id?: string; status?: string; error?: string;
  /** The form itself is the problem, and one tap that loads it again is the answer: over (`lapsed`), or it did not open. `unconfirmed`: the card may be
   *  charged and the site has not said so yet, so the page is read again and the form is not used again. */
  code?: 'lapsed' | 'unconfirmed' | CardTrouble }

const NOT_CONFIRMED = 'We could not confirm the card yet. Wait a moment and reload the page: you are never charged twice.';
const sent = new Set<string>();
/** Never throws and never waits: the payment goes on. `k` and `kind` name the report for a site that takes errors on its beacon route. */
function report(path: string | undefined, what: string, detail?: unknown): void {
  const message = cardFormFault(what, detail);
  if (!message || sent.has(message) || sent.size >= 5) return;
  sent.add(message);
  void fetch(path ?? '/api/client-error', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ k: 'client_error', kind: 'client_error', message, path: location.pathname }) }).catch(() => undefined);
}

const CLOSED = 'The payment window was closed. Nothing was charged.';
/** A site's reset takes the browser's own look off a dialog and its buttons: the payment window brings the little it needs. */
const dress = (el: HTMLElement, css: Partial<CSSStyleDeclaration>): void => { Object.assign(el.style, css); };
const LAPSED: AirwallexResult = { ok: false, code: 'lapsed', error: 'The payment form timed out. Nothing was charged. Load the card form again to pay.' };
/** The words of the one button every page offers when the form itself is the problem. */
export const LOAD_AGAIN = 'Load the card form again';
export const READ_AGAIN = 'Load this page again';
/** Airwallex shows an empty box, with no error, when it cannot read the payment: after this long the person is told. */
export const READY_WAIT_MS = 15_000;

/** When this page first had each token: a page kept open, or come back to, is as old as that and not as its last drawing. */
const seen = new Map<string, number>();
export function seenAirwallex(token: string): number {
  const at = seen.get(token) ?? Date.now();
  seen.set(token, at);
  return at;
}
const told = new Set<string>();
function trouble(look: AirwallexLook, what: CardTrouble): void {
  if (!look.onTrouble || told.has(what)) return;
  told.add(what);
  try { void Promise.resolve(look.onTrouble(what)).catch(() => undefined); } catch { /* the payment page goes on */ }
}

/** Opens the Drop-in for this token (the clientSecret of a started payment) and confirms its answer on the server. */
export async function payWithAirwallex(token: string, look: AirwallexLook): Promise<AirwallexResult> {
  const t = readDropInToken(token);
  const fault = (what: string, detail?: unknown) => report(look.reportPath, what, detail);
  if (!t) { fault('the payment could not be read'); return LAPSED; }
  // an old page: Airwallex would show an empty box, so it is never opened
  if (dropInLapsed(t, seenAirwallex(token), Date.now())) return LAPSED;
  try { await loadAirwallex(t.env); } catch (e) { fault('did not load', e); trouble(look, 'not_loaded'); throw e; }
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby', 'awx-pay-h');
  dialog.dataset.testid = 'airwallex-dialog';
  const head = document.createElement('div');
  const h = document.createElement('h2');
  h.id = 'awx-pay-h';
  h.textContent = 'Pay securely';
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.textContent = '×';
  dress(dialog, { margin: 'auto', padding: '20px', border: '0', borderRadius: '12px', width: 'min(480px, calc(100vw - 24px))', maxHeight: 'calc(100dvh - 24px)', overflow: 'auto', background: '#fff', color: '#000' });
  dress(head, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' });
  dress(h, { margin: '0', fontSize: '20px', fontWeight: '700' });
  dress(close, { minWidth: '44px', minHeight: '44px', fontSize: '24px', border: '0', background: 'none', color: '#000', cursor: 'pointer' });
  head.append(h, close);
  const note = document.createElement('p');
  note.textContent = `${look.cardOnly ? 'Card' : 'Card, Apple Pay or Google Pay'}, in Airwallex's secure form. ${look.brand} never sees your card number.`;
  const mount = document.createElement('div');
  mount.id = `awx-dropin-${t.intent}`;
  const wait = document.createElement('p');
  wait.setAttribute('role', 'status');
  wait.textContent = 'Loading the card form.';
  dress(note, { margin: '8px 0 12px', fontSize: '14px' });
  dress(wait, { margin: '0 0 12px' });
  dialog.append(head, note, wait, mount);
  document.body.appendChild(dialog);
  dialog.showModal();
  const onBlocked = (ev: SecurityPolicyViolationEvent) => { if (/airwallex|apple/i.test(ev.blockedURI)) fault('blocked by our security policy', `${ev.violatedDirective} ${ev.blockedURI.split('?')[0]}`); };
  document.addEventListener('securitypolicyviolation', onBlocked);
  const consent = t.save && t.customer ? { customer_id: t.customer, payment_consent: { next_triggered_by: 'merchant', merchant_trigger_reason: 'unscheduled' } } : {};
  let el: AwxElement | null = null;
  let slow: ReturnType<typeof setTimeout> | undefined;
  const done = await new Promise<AirwallexResult>((resolve) => {
    let over = false;
    slow = setTimeout(() => {
      fault('the card window stayed empty for 15 seconds');
      trouble(look, 'empty');
      wait.setAttribute('role', 'alert');
      wait.textContent = 'The card form did not open. Nothing was charged. ';
      const again = document.createElement('button');
      again.type = 'button';
      again.textContent = LOAD_AGAIN;
      dress(again, { display: 'block', width: '100%', minHeight: '48px', margin: '12px 0 0', border: '2px solid #000', borderRadius: '8px', background: '#fff', color: '#000', fontWeight: '600', cursor: 'pointer' });
      again.onclick = () => { finish({ ok: false, code: 'empty', error: 'The card form did not open. Nothing was charged.' }); (look.reload ?? (() => location.reload()))(); };
      wait.append(again);
    }, READY_WAIT_MS);
    const finish = (r: AirwallexResult) => { if (!over) { over = true; resolve(r); } };
    close.onclick = () => finish({ ok: false, error: CLOSED });
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish({ ok: false, error: CLOSED }); });
    window.AirwallexComponentsSDK!.createElement('dropIn', {
      intent_id: t.intent, client_secret: t.secret, currency: t.currency, ...consent,
      autoCapture: t.mode === 'auto', ...(t.mode === 'preauth' ? { authorizationType: 'pre_auth' } : {}),
      methods: look.cardOnly ? ['card'] : ['card', 'applepay', 'googlepay'],
      applePayRequestOptions: { countryCode: 'CA', totalPriceLabel: look.brand }, googlePayRequestOptions: { countryCode: 'CA', merchantInfo: { merchantName: look.brand } },
      appearance: { mode: 'light', variables: { colorBrand: look.color, colorText: '#000000' } }, layout: { type: 'accordion' }
    }).then((e) => {
      el = e;
      // a form that opens late takes the message away again
      e.on('ready', () => { clearTimeout(slow); wait.remove(); });
      e.mount(mount);
      e.on('success', () => finish({ ok: true }));
      // a declined card is shown inside the Drop-in, which lets the person try another: the dialog stays open
      e.on('error', (ev) => {
        fault('the secure form gave an error', ev.detail);
        // an expired card is the person's to change; an expired payment window closes the form
        if (cardFormFault('', ev.detail) && /client.?secret|expired/i.test(String((ev.detail?.error as { message?: string } | undefined)?.message ?? ''))) finish(LAPSED);
      });
    }).catch((e) => { fault('the secure form did not open', e); trouble(look, 'not_loaded'); finish({ ok: false, code: 'not_loaded', error: 'The card form did not load. Nothing was charged.' }); });
  });
  clearTimeout(slow);
  document.removeEventListener('securitypolicyviolation', onBlocked);
  try { (el as AwxElement | null)?.destroy?.(); } catch { /* already gone */ }
  dialog.close();
  dialog.remove();
  if (!done.ok) return done;
  // from here the card may be charged: a confirm that fails never says that nothing happened
  try {
    const r = await fetch(look.confirmPath ?? '/api/payments/airwallex/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intent: t.intent }), credentials: 'same-origin' });
    const b = (await r.json().catch(() => ({ ok: false }))) as { ok: boolean; id?: string; status?: string; error?: string };
    if (b.ok && b.id) return { ok: true, id: b.id, status: b.status };
    fault('the site did not confirm the payment', b.error ?? `${r.status} ${b.status ?? ''}`.trim());
    return { ok: false, code: 'unconfirmed', error: b.error ?? NOT_CONFIRMED };
  } catch (e) {
    fault('the site did not confirm the payment', e);
    return { ok: false, code: 'unconfirmed', error: NOT_CONFIRMED };
  }
}
