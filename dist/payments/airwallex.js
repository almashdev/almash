import { AirwallexError, cents, dollars, requestId } from "./airwallex-api.js";
import { holdWindowDays } from "./provider.js";
import { dropInToken } from "./airwallex-token.js";
import { payRefusal } from "./refusal.js";
export { dropInToken, readDropInToken } from "./airwallex-token.js";
// REQ-064: the Airwallex adapter for every Almash business, behind the same PaymentsAdapter as Stripe, so
// every money flow (pay pages, pay links, deposits, saved-card charges, refunds) runs on Airwallex with no change to the
// callers. Ported from the CarmaCars adapter (REQ-741). One joint Almash Airwallex account serves every brand; each
// brand passes its own `descriptor` (the name on the card statement) and `brand` (the name in refund reasons).
//   - Real PaymentIntents (int_...) with our metadata; statuses are given in Stripe's words.
//   - The card form is Airwallex's Drop-in element (airwallex-browser.ts): card, Apple Pay and Google Pay in Airwallex's
//     own frames. The browser gets one token (clientSecret) holding the intent id, its client secret and how it is
//     captured; the result is always read again from Airwallex on our server before anything is recorded.
//   - Holds: auto_capture false; extendedHold asks for a pre_auth (Visa and Mastercard: up to 30 days; any other card
//     falls back to 7 days), so captureBefore says when the hold lapses.
//   - The saved card is an Airwallex payment consent (cst_...), made when the person pays (next_triggered_by merchant):
//     later charges and holds confirm a new intent with it. Without a consent a later charge goes by pay link.
//   - A client secret lasts 60 minutes and cannot be renewed: a page opened later gets a new intent.
// Pure apart from its injected API client.
const DAY = 86_400_000;
const SECRET_LIFE_MS = 50 * 60_000;
/** the longest a customer's answer waits for the staff alert of a refused payment */
const TELL_WAIT_MS = 2000;
const STATUS = {
    REQUIRES_PAYMENT_METHOD: 'requires_payment_method', REQUIRES_CUSTOMER_ACTION: 'requires_action', REQUIRES_CAPTURE: 'requires_capture',
    PENDING: 'processing', PENDING_REVIEW: 'processing', SUCCEEDED: 'succeeded', CANCELLED: 'canceled'
};
export const statusOf = (s) => STATUS[String(s ?? '').toUpperCase()] ?? 'requires_payment_method';
const FAILURES = {
    authorization_failed: 'Your card was declined.', authentication_failed: 'Your bank did not confirm the payment.', fraud_rejected: 'The payment was refused by the risk check.',
    capture_failed: 'The payment could not be captured.', provider_unavailable: 'The card network did not answer. Try again in a moment.', system_unavailable: 'Airwallex did not answer. Try again in a moment.'
};
/** The card of the last attempt (a card, or the card behind Apple Pay or Google Pay): brand and last four only. */
export function cardOf(i) {
    const pm = i.latest_payment_attempt?.payment_method;
    const c = pm?.card ?? pm?.applepay?.tokenized_card ?? pm?.googlepay?.tokenized_card;
    if (!c || !/^\d{4}$/.test(String(c.last4 ?? '')))
        return null;
    const kind = String(c.card_type ?? c.type ?? '').toLowerCase();
    return {
        brand: String(c.brand ?? 'card').toLowerCase(), last4: String(c.last4), expMonth: Number(c.expiry_month ?? 0) || 0, expYear: Number(c.expiry_year ?? 0) || 0,
        funding: kind === 'credit' || kind === 'debit' || kind === 'prepaid' ? kind : 'unknown', name: c.name ? String(c.name) : null,
        fingerprint: c.fingerprint ? `airwallex:${c.fingerprint}` : null, country: c.issuer_country_code ? String(c.issuer_country_code) : null
    };
}
export const modeOf = (md) => (md?.capture === 'preauth' ? 'preauth' : md?.capture === 'manual' ? 'manual' : 'auto');
export function toIntent(i, env, now = Date.now()) {
    const status = statusOf(i.status);
    const a = i.latest_payment_attempt;
    const md = { ...(i.metadata ?? {}) };
    const amount = cents(i.amount);
    const brand = String(cardOf(i)?.brand ?? '').toLowerCase();
    const preauth = a?.payment_method_options?.card?.authorization_type === 'pre_auth' && (brand === 'visa' || brand === 'mastercard');
    const placed = Date.parse(String(a?.created_at ?? ''));
    const made = Date.parse(String(i.created_at ?? ''));
    const left = made + SECRET_LIFE_MS - now;
    const open = status === 'requires_payment_method' || status === 'requires_action';
    return {
        id: i.id, status, amountCents: amount, amountCapturableCents: status === 'requires_capture' ? amount - cents(i.captured_amount) : 0,
        amountReceivedCents: status === 'succeeded' ? cents(i.captured_amount ?? i.amount) : 0, currency: String(i.currency ?? 'CAD').toLowerCase(),
        // a client secret Airwallex no longer takes is none at all: the pages make a new intent
        clientSecret: open && i.client_secret && (left > 0 || !i.created_at)
            ? dropInToken({ env, intent: i.id, secret: i.client_secret, currency: String(i.currency ?? 'CAD'), mode: modeOf(md), save: md.save_card === 'true', customer: i.customer_id ?? null, ...(Number.isFinite(left) ? { left } : {}) })
            : null,
        metadata: md, customerId: i.customer_id ?? null, paymentMethodId: i.payment_consent_id ?? a?.payment_consent_id ?? null, chargeId: a?.id ?? null, card: cardOf(i),
        lastError: open && a?.failure_code ? FAILURES[a.failure_code] ?? 'Your card was declined.' : null, lastErrorCode: a?.failure_code ?? null,
        captureBefore: status === 'requires_capture' && Number.isFinite(placed) ? Math.floor((placed + holdWindowDays('airwallex', preauth) * DAY) / 1000) - 3600 : null,
        extendedAuth: preauth, setup: false
    };
}
export function refundOf(r) {
    const s = String(r.status).toUpperCase();
    return { id: r.id, status: s === 'ACCEPTED' || s === 'SETTLED' ? 'succeeded' : s === 'FAILED' ? 'failed' : 'pending', amountCents: cents(r.amount), failureReason: s === 'FAILED' ? r.failure_details?.message ?? 'Airwallex could not refund it' : null };
}
const notHere = (what) => new Error(`${what} is not available with Airwallex`);
const orderId = (md, key) => `${md.purpose ?? 'pay'}-${md.order_id ?? md.booking_number ?? key}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
const str = (md) => Object.fromEntries(Object.entries(md).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k.slice(0, 50), String(v).slice(0, 500)]));
export function airwallexAdapter(api, o) {
    const env = o.env ?? 'prod';
    const now = o.now ?? (() => Date.now());
    const view = (i) => toIntent(i, env, now());
    async function tell(r) {
        if (!o.onRefused)
            return;
        let t;
        await Promise.race([o.onRefused(r).catch(() => undefined), new Promise((ok) => { t = setTimeout(ok, TELL_WAIT_MS); })]);
        clearTimeout(t);
    }
    /** a new intent (request_id: our key); one cancelled, for another amount or past its client secret's life is followed by a fresh one */
    async function create(key, amountCents, customerId, description, metadata, mode, save, renew = true, currency = 'CAD') {
        const md = str({ ...metadata, processor: 'airwallex', capture: mode === 'auto' ? 'automatic' : mode, ...(save ? { save_card: 'true' } : {}) });
        const order = orderId(md, key);
        const body = (rid) => ({ request_id: rid, amount: dollars(amountCents), currency: currency.toUpperCase(), merchant_order_id: order, descriptor: o.descriptor,
            metadata: { ...md, description: description.slice(0, 500) }, ...(customerId ? { customer_id: customerId } : {}) });
        const payable = (i) => ['requires_payment_method', 'requires_action'].includes(statusOf(i.status));
        const ended = (i) => statusOf(i.status) === 'canceled';
        // A used request_id gives the payment first made under it, or 400 duplicate_request (one Airwallex refused stays used). The
        // payment is then found in the order's list. With none there, a payment page (renew) goes on under the next `again` id; a
        // saved-card charge never does.
        let listed = [];
        const list = async () => {
            listed = [];
            for (let page = 0; page < 10; page++) {
                const r = await api.intents({ merchant_order_id: order, page_size: 100, ...(page ? { page_num: page } : {}) });
                listed.push(...r.items);
                if (!r.has_more)
                    return;
            }
        };
        /** the listed payment of one step: read again (a list can be behind), and never two open when a late list made two */
        const kept = async (rids) => {
            const found = rids.flatMap((rid) => listed.find((x) => x.request_id === rid) ?? []);
            if (!found.length)
                return null;
            const all = await Promise.all(found.map((x) => (ended(x) ? x : api.intent(x.id))));
            let keep = all.find((x) => !payable(x) && !ended(x)) ?? all[all.length - 1];
            for (const x of all)
                if (x !== keep && payable(x))
                    keep = (await replaced(x, 'Replaced: opened twice')) ?? keep;
            return keep;
        };
        const step = async (k) => {
            const rids = await Promise.all(Array.from({ length: renew ? 6 : 1 }, (_, n) => requestId(n ? `${k}:again:${n}` : k)));
            try {
                const known = await kept(rids);
                if (known)
                    return known;
                for (const rid of rids) {
                    try {
                        const i = await api.createIntent(body(rid));
                        // an answer that is not brand new is the first payment as it was then: what became of it is read
                        const made = Date.parse(String(i.created_at ?? '')) > now() - 5000 ? i : await api.intent(i.id);
                        if (rid === rids[0])
                            return made;
                        // opened beside a used id: when the earlier payment shows up in the list after all, that one stays and this one goes
                        await list();
                        const first = await kept(rids.filter((x) => x !== rid));
                        return first && !ended(first) ? (await replaced(made, 'Replaced: opened twice')) ?? first : made;
                    }
                    catch (e) {
                        if (e?.code !== 'duplicate_request')
                            throw e;
                        // the same page opened twice at once: the other one's payment can take a moment to be listed
                        for (const wait of [0, 700, 1500, 4000]) {
                            if (wait)
                                await new Promise((ok) => setTimeout(ok, wait));
                            await list();
                            const first = await kept(rids);
                            if (first)
                                return first;
                        }
                        if (rid === rids[rids.length - 1])
                            throw e;
                    }
                }
                throw new Error('The payment could not be opened.');
            }
            catch (e) {
                if (renew) {
                    const reference = md.reference ?? md.order_number ?? md.booking_number ?? null;
                    await tell({ key: reference ?? md.order_id ?? md.payment_id ?? md.payment_request_id ?? key, reference, what: description, reason: payRefusal(e) });
                }
                throw e;
            }
        };
        // an old payment is cancelled before a new one is opened, so a page still open on it can never pay it as well; when it
        // was paid or authorized meanwhile, it is the answer. One that could not be cancelled stops here: never two open.
        const replaced = async (old, why) => {
            const is = await api.intent(old.id);
            if (ended(is))
                return null;
            if (!payable(is))
                return is;
            try {
                await api.cancel(old.id, { request_id: await requestId(`cancel:renew:${old.id}:${now()}`), cancellation_reason: why });
                return null;
            }
            catch (e) {
                const again = await api.intent(old.id);
                if (ended(again))
                    return null;
                if (payable(again))
                    throw e;
                return again;
            }
        };
        let i = await step(key);
        if (!renew) {
            if (cents(i.amount) !== amountCents)
                throw new Error('This charge was already made for another amount.');
            return view(i);
        }
        // One payment is open at a time for a key. A cancelled one is never handed to a form: the next one's id is made from it,
        // so every caller, at any time, walks to the same payment. A changed amount or an expired window cancels and goes on.
        for (let n = 0; n < 500; n++) {
            if (!ended(i)) {
                if (!payable(i))
                    return view(i);
                const changed = cents(i.amount) !== amountCents;
                // a check at the bank that was left half way (requires_action) runs out too, and is then no form either
                const stale = Date.parse(String(i.created_at ?? '')) <= now() - SECRET_LIFE_MS;
                if (!changed && !stale)
                    return view(i);
                const paid = await replaced(i, changed ? 'Replaced: the amount changed' : 'Renewed: the payment window expired');
                if (paid)
                    return view(paid);
            }
            else if (!listed.length)
                await list(); // a payment renewed many times is walked in the list, not call by call
            i = await step(`${key}:after:${i.id}`);
        }
        throw new Error('The payment could not be opened.');
    }
    async function must(id) {
        if (/^(pi|seti|ch)_/.test(id))
            throw new Error(`${id} is a Stripe payment: Stripe closed the account. Look it up in the Stripe records`);
        if (/^hc_/.test(id))
            throw new Error(`${id} is a Helcim payment: look it up in Helcim`);
        return api.intent(id);
    }
    const adapter = {
        name: 'airwallex', mode: env === 'prod' ? 'live' : 'test', api, env,
        async createCustomer(r) {
            const merchantId = `${o.customerPrefix}${r.partyId.replace(/[^A-Za-z0-9]/g, '').slice(0, 40)}`;
            const found = await api.findCustomer(merchantId).catch(() => null);
            if (found)
                return { id: found.id };
            const [first, ...rest] = (r.name || '').trim().split(/\s+/);
            try {
                return { id: (await api.createCustomer({ request_id: await requestId(`customer:${merchantId}`), merchant_customer_id: merchantId, email: r.email || undefined, first_name: first || undefined, last_name: rest.join(' ') || undefined })).id };
            }
            catch (e) {
                const again = await api.findCustomer(merchantId).catch(() => null);
                if (again)
                    return { id: again.id };
                await tell({ key: r.partyId, reference: null, what: 'A customer', reason: payRefusal(e) });
                throw e;
            }
        },
        createIntent: (r) => create(r.idempotencyKey, r.amountCents, r.customerId || null, r.description, r.metadata, (r.capture ?? 'automatic') === 'manual' ? (r.extendedHold ? 'preauth' : 'manual') : 'auto', r.saveCard ?? true, true, r.currency ?? 'cad'),
        async createCardSetup() { throw notHere('Saving a card without a payment'); },
        async retrieveCardSetup(id) { return view(await must(id)); },
        async retrieveIntent(id) { return view(await must(id)); },
        // a hold not confirmed yet asks for a standard 7-day hold instead of the pre_auth: the same intent, the box asks again
        async standardHold(id) {
            const i = await must(id);
            return view({ ...i, metadata: { ...(i.metadata ?? {}), capture: i.metadata?.capture === 'preauth' ? 'manual' : i.metadata?.capture ?? 'automatic' } });
        },
        async captureIntent(id, key, amountCents) {
            const i = await must(id);
            if (statusOf(i.status) === 'succeeded')
                return view(i);
            if (statusOf(i.status) !== 'requires_capture')
                throw new Error(`This payment could not be captured because it has a status of ${statusOf(i.status)}.`);
            const amount = Math.min(amountCents ?? cents(i.amount), cents(i.amount));
            return view(await api.capture(id, { request_id: await requestId(`capture:${key}`), amount: dollars(amount) }));
        },
        async cancelIntent(id, key) {
            const i = await must(id);
            const s = statusOf(i.status);
            if (s === 'canceled')
                return view(i);
            if (s === 'succeeded')
                throw new Error('You cannot cancel this payment because it has a status of succeeded.');
            return view(await api.cancel(id, { request_id: await requestId(`cancel:${key}`), cancellation_reason: `Released by ${o.brand}` }));
        },
        // a later charge or hold on the saved card (the payment consent): merchant initiated, never the person's input
        async chargeOffSession(r) {
            const mode = (r.capture ?? 'automatic') === 'manual' ? (r.extendedHold ? 'preauth' : 'manual') : 'auto';
            // never renewed: a saved-card charge has no client secret, and a second intent could charge the card twice
            const i0 = await create(r.idempotencyKey, r.amountCents, r.customerId || null, r.description, r.metadata, mode, false, false, r.currency ?? 'cad');
            if (i0.status !== 'requires_payment_method')
                return i0;
            if (!r.paymentMethodId)
                return { ...i0, clientSecret: null, lastError: 'No card is saved: send a pay link', lastErrorCode: 'no_saved_card' };
            try {
                // an account on an API version before 2024-02-22 reads the saved card from payment_consent_reference only and ignores
                // payment_consent_id (it then asks for the card number and every saved-card charge is refused): both are sent
                return view(await api.confirm(i0.id, { request_id: await requestId(`confirm:${r.idempotencyKey}`), payment_consent_id: r.paymentMethodId, payment_consent_reference: { id: r.paymentMethodId },
                    payment_method_options: { card: { auto_capture: mode === 'auto', ...(mode === 'preauth' ? { authorization_type: 'pre_auth' } : {}) } } }));
            }
            catch (e) {
                if (!(e instanceof AirwallexError) || e.status >= 500 || e.status === 401 || e.status === 429)
                    throw e;
                // a repeat of a charge that went through is refused too: the payment itself says whether the card was charged
                const is = await api.intent(i0.id);
                if (['succeeded', 'requires_capture', 'processing'].includes(statusOf(is.status)))
                    return view(is);
                return { ...i0, clientSecret: null, lastError: e.message || 'Your card was declined.', lastErrorCode: e.code };
            }
        },
        async refund(r) {
            const id = r.paymentIntentId;
            if (!id)
                throw new Error(r.chargeId ? `${r.chargeId} is not an Airwallex payment: refund it where it was taken` : 'No payment to refund');
            const i = await must(id);
            if (statusOf(i.status) !== 'succeeded')
                throw new Error(`This payment cannot be refunded because it has a status of ${statusOf(i.status)}.`);
            if (!Number.isInteger(r.amountCents) || r.amountCents <= 0)
                throw new Error('A refund is a whole number of cents above zero.');
            const request_id = await requestId(`refund:${r.idempotencyKey}`);
            const all = (await api.refunds({ payment_intent_id: id, page_size: 100 })).items;
            // asked again after a lost answer: the refund made the first time is the answer, never a second one and never "greater than the charge"
            const before = all.find((x) => x.request_id === request_id);
            if (before) {
                if (cents(before.amount) !== r.amountCents)
                    throw new Error('This refund was already made with another amount.');
                return refundOf(before);
            }
            // every refund of this payment counts (pending ones too), so two quick refunds can never pass together
            const made = all.filter((x) => String(x.status).toUpperCase() !== 'FAILED').reduce((t, x) => t + cents(x.amount), 0);
            const left = cents(i.captured_amount ?? i.amount) - Math.max(made, cents(i.latest_payment_attempt?.refunded_amount));
            if (r.amountCents > left)
                throw new Error('Refund amount is greater than the charge.');
            return refundOf(await api.refund({ request_id, payment_intent_id: id, amount: dollars(r.amountCents),
                reason: (r.metadata.reason ?? `${o.brand} refund`).slice(0, 128), metadata: str(r.metadata) }));
        },
        // Connect Express payouts are Stripe only: payouts are an Admin To do (money out is never automatic)
        async createConnectAccount() { throw notHere('Connect accounts'); },
        async retrieveConnectAccount() { throw notHere('Connect accounts'); },
        async createAccountLink() { throw notHere('Connect accounts'); },
        async createLoginLink() { throw notHere('Connect accounts'); },
        async createTransfer() { throw notHere('Transfers'); },
        async reverseTransfer() { throw notHere('Transfers'); },
        async lookup(id) { const raw = await must(id); return { intent: view(raw), raw }; }
    };
    return adapter;
}
