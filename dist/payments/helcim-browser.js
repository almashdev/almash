// The browser side of HelcimPay.js (reference platform release 50): the card form opens in Helcim's own modal when the
// person presses Pay, so the card number never touches the business's pages. The modal's answer goes to the business's
// confirm route (helcim-routes.ts), which checks it before anything is recorded. A declined card gets a new checkout
// session for the next try. Browser only: import it from a client component.
export const HELCIM_JS = 'https://secure.helcim.app/helcim-pay/services/start.js';
export const HELCIM_ORIGIN = 'https://secure.helcim.app';
let loading = null;
export function loadHelcim() {
    if (window.appendHelcimPayIframe)
        return Promise.resolve();
    loading ??= new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = HELCIM_JS;
        const nonce = document.querySelector('script[nonce]')?.nonce;
        if (nonce)
            s.nonce = nonce;
        s.onload = () => (window.appendHelcimPayIframe ? resolve() : reject(new Error('Helcim did not load')));
        s.onerror = () => { loading = null; reject(new Error('Helcim did not load')); };
        document.head.appendChild(s);
    });
    return loading;
}
function openModal(token) {
    return new Promise((resolve) => {
        const name = `helcim-pay-js-${token}`;
        const on = (e) => {
            if (e.origin !== HELCIM_ORIGIN)
                return;
            const d = e.data;
            if (!d || d.eventName !== name)
                return;
            if (d.eventStatus === 'SUCCESS' || d.eventStatus === 'ABORTED' || d.eventStatus === 'HIDE') {
                window.removeEventListener('message', on);
                resolve({ status: d.eventStatus, message: d.eventMessage });
            }
        };
        window.addEventListener('message', on);
        window.appendHelcimPayIframe(token, true);
    });
}
/** Opens the modal for this checkout session and confirms its answer on the server. `token` in the answer is the session
 *  for the next try (a new one after a decline). */
export async function payWithHelcim(token, confirmPath = '/api/payments/helcim/confirm') {
    const post = async (body) => {
        const r = await fetch(confirmPath, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
        return (await r.json().catch(() => ({ ok: false })));
    };
    await loadHelcim();
    const a = await openModal(token);
    window.removeHelcimPayIframe?.();
    if (a.status === 'SUCCESS') {
        const r = await post({ checkoutToken: token, message: a.message });
        return r.ok && r.id ? { ok: true, id: r.id, status: r.status, token } : { ok: false, error: r.error ?? 'We could not confirm the card yet. Wait a moment and reload the page: you are never charged twice.', token };
    }
    if (a.status === 'ABORTED') {
        const r = await post({ checkoutToken: token, renew: true }).catch(() => null);
        return { ok: false, error: 'Your card was declined. Try again, or use another card.', token: r?.checkoutToken ?? token };
    }
    return { ok: false, error: 'The card window was closed. Nothing was charged.', token };
}
