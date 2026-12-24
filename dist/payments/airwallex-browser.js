import { readDropInToken } from "./airwallex-token.js";
import { cardFormFault } from "./card-form.js";
export const AIRWALLEX_JS = 'https://static.airwallex.com/components/sdk/v1/index.js';
let loading = null;
let inited = null;
export function loadAirwallex(env) {
    loading ??= new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = AIRWALLEX_JS;
        const nonce = document.querySelector('script[nonce]')?.nonce;
        if (nonce)
            s.nonce = nonce;
        s.onload = () => { if (window.AirwallexComponentsSDK)
            resolve();
        else {
            loading = null;
            reject(new Error('the script loaded without its SDK'));
        } };
        s.onerror = () => { loading = null; reject(new Error('the script was blocked or offline')); };
        document.head.appendChild(s);
    });
    return loading.then(async () => {
        if (inited === env)
            return;
        await window.AirwallexComponentsSDK.init({ env, enabledElements: ['payments'], locale: 'en' });
        inited = env;
    });
}
const NOT_CONFIRMED = 'We could not confirm the card yet. Wait a moment and reload the page: you are never charged twice.';
const sent = new Set();
/** Never throws and never waits: the payment goes on. `k` and `kind` name the report for a site that takes errors on its beacon route. */
function report(path, what, detail) {
    const message = cardFormFault(what, detail);
    if (!message || sent.has(message) || sent.size >= 5)
        return;
    sent.add(message);
    void fetch(path ?? '/api/client-error', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ k: 'client_error', kind: 'client_error', message, path: location.pathname }) }).catch(() => undefined);
}
const CLOSED = 'The payment window was closed. Nothing was charged.';
/** Opens the Drop-in for this token (the clientSecret of a started payment) and confirms its answer on the server. */
export async function payWithAirwallex(token, look) {
    const t = readDropInToken(token);
    const fault = (what, detail) => report(look.reportPath, what, detail);
    if (!t) {
        fault('the payment could not be read');
        return { ok: false, error: 'The payment form is out of date. Reload the page: nothing was charged.' };
    }
    try {
        await loadAirwallex(t.env);
    }
    catch (e) {
        fault('did not load', e);
        throw e;
    }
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
    head.append(h, close);
    const note = document.createElement('p');
    note.textContent = `${look.cardOnly ? 'Card' : 'Card, Apple Pay or Google Pay'}, in Airwallex's secure form. ${look.brand} never sees your card number.`;
    const mount = document.createElement('div');
    mount.id = `awx-dropin-${t.intent}`;
    dialog.append(head, note, mount);
    document.body.appendChild(dialog);
    dialog.showModal();
    const onBlocked = (ev) => { if (/airwallex|apple/i.test(ev.blockedURI))
        fault('blocked by our security policy', `${ev.violatedDirective} ${ev.blockedURI.split('?')[0]}`); };
    document.addEventListener('securitypolicyviolation', onBlocked);
    const consent = t.save && t.customer ? { customer_id: t.customer, payment_consent: { next_triggered_by: 'merchant', merchant_trigger_reason: 'unscheduled' } } : {};
    let el = null;
    const done = await new Promise((resolve) => {
        let over = false;
        const finish = (r) => { if (!over) {
            over = true;
            resolve(r);
        } };
        close.onclick = () => finish({ ok: false, error: CLOSED });
        dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish({ ok: false, error: CLOSED }); });
        window.AirwallexComponentsSDK.createElement('dropIn', {
            intent_id: t.intent, client_secret: t.secret, currency: t.currency, ...consent,
            autoCapture: t.mode === 'auto', ...(t.mode === 'preauth' ? { authorizationType: 'pre_auth' } : {}),
            methods: look.cardOnly ? ['card'] : ['card', 'applepay', 'googlepay'],
            applePayRequestOptions: { countryCode: 'CA', totalPriceLabel: look.brand }, googlePayRequestOptions: { countryCode: 'CA', merchantInfo: { merchantName: look.brand } },
            appearance: { mode: 'light', variables: { colorBrand: look.color, colorText: '#000000' } }, layout: { type: 'accordion' }
        }).then((e) => {
            el = e;
            e.mount(mount);
            e.on('success', () => finish({ ok: true }));
            // a declined card is shown inside the Drop-in, which lets the person try another: the dialog stays open
            e.on('error', (ev) => {
                fault('the secure form gave an error', ev.detail);
                // an expired card is the person's to change; an expired payment window closes the form
                if (cardFormFault('', ev.detail) && /client.?secret|expired/i.test(String(ev.detail?.error?.message ?? '')))
                    finish({ ok: false, error: 'The payment form timed out. Reload the page and pay again: nothing was charged.' });
            });
        }).catch((e) => { fault('the secure form did not open', e); finish({ ok: false, error: 'The payment form did not load. Reload the page: nothing was charged.' }); });
    });
    document.removeEventListener('securitypolicyviolation', onBlocked);
    try {
        el?.destroy?.();
    }
    catch { /* already gone */ }
    dialog.close();
    dialog.remove();
    if (!done.ok)
        return { ok: false, error: done.error };
    // from here the card may be charged: a confirm that fails never says that nothing happened
    try {
        const r = await fetch(look.confirmPath ?? '/api/payments/airwallex/confirm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intent: t.intent }), credentials: 'same-origin' });
        const b = (await r.json().catch(() => ({ ok: false })));
        if (b.ok && b.id)
            return { ok: true, id: b.id, status: b.status };
        fault('the site did not confirm the payment', b.error ?? `${r.status} ${b.status ?? ''}`.trim());
        return { ok: false, error: b.error ?? NOT_CONFIRMED };
    }
    catch (e) {
        fault('the site did not confirm the payment', e);
        return { ok: false, error: NOT_CONFIRMED };
    }
}
