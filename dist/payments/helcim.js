import { cents, dollars, HelcimError, helcimApi, verifyCheckoutHash } from "./helcim-api.js";
import { holdWindowDays } from "./provider.js";
const TOKEN_LIFE_MS = 55 * 60 * 1000; // a checkout session lasts 60 minutes (Helcim): renewed 5 minutes before
const DAY = 86_400_000;
const BRANDS = { VI: 'visa', MC: 'mastercard', AX: 'amex', DI: 'discover', DCI: 'diners', JCB: 'jcb', UP: 'unionpay', IN: 'interac', DB: 'debit' };
/** Helcim's card in the shape the kit records (brand and last four only). Only Helcim's own debit and Interac types
 *  count as debit: Helcim does not say whether a Visa or Mastercard is a debit card. */
export function cardOf(t) {
    const last4 = String(t.cardNumber ?? '').replace(/\D/g, '').slice(-4);
    if (!/^\d{4}$/.test(last4))
        return null;
    const code = String(t.cardType ?? '').toUpperCase();
    return { brand: BRANDS[code] ?? (String(t.cardType ?? '').toLowerCase() || 'card'), last4, expMonth: 0, expYear: 0, funding: code === 'DB' || code === 'IN' ? 'debit' : 'credit',
        name: t.cardHolderName ? String(t.cardHolderName) : null, fingerprint: t.cardToken ? `helcim:${String(t.cardToken).slice(-12)}` : null, country: null };
}
export function helcimIntent(r, windowDays = 7) {
    const held = r.status === 'requires_capture';
    return {
        id: r.id, status: r.status, amountCents: r.amountCents, amountCapturableCents: held ? r.capturableCents : 0, amountReceivedCents: r.capturedCents, currency: 'cad',
        clientSecret: r.status === 'requires_payment_method' ? r.checkoutToken : null, metadata: { ...r.metadata }, customerId: r.customerCode,
        paymentMethodId: r.cardToken, chargeId: r.captureTransactionId ? String(r.captureTransactionId) : r.transactionId ? String(r.transactionId) : null,
        card: r.card, lastError: r.lastError, lastErrorCode: r.lastError ? 'card_declined' : null,
        // a preauth must be captured within the window; a hold charged instead never lapses
        captureBefore: held && !r.heldAsCharge && r.placedAt ? Math.floor((r.placedAt + windowDays * DAY) / 1000) - 3600 : null,
        extendedAuth: false, setup: r.capture === 'verify'
    };
}
const notOnHelcim = (what) => new Error(`${what} is not available with Helcim (Helcim has no Connect): pay out by bank transfer and record it`);
export function helcimAdapter(token, store, o = {}, f) {
    const api = helcimApi(token, f);
    const now = o.now ?? (() => Date.now());
    const ip = o.serverIp ?? '';
    const window = holdWindowDays('helcim');
    const prefix = (o.customerPrefix ?? 'AL').replace(/[^A-Z]/g, '').slice(0, 4) || 'AL';
    const newId = () => `hc_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
    async function session(r) {
        const s = await api.initialize({ paymentType: expectedType(r), amount: dollars(r.amountCents), currency: 'CAD',
            ...(r.customerCode ? { customerCode: r.customerCode } : {}), ...(o.terminalId ? { terminalId: o.terminalId } : {}) });
        return { ...r, checkoutToken: s.checkoutToken, secretToken: s.secretToken, tokenAt: now() };
    }
    async function fresh(r) {
        if (r.status !== 'requires_payment_method' || r.kind === 'charge' || (r.checkoutToken && r.tokenAt && now() - r.tokenAt < TOKEN_LIFE_MS))
            return r;
        const x = await session(r);
        await store.put(x);
        return x;
    }
    async function must(id) {
        const r = await store.get(id);
        if (r)
            return r;
        if (/^(pi|seti|ch)_/.test(id))
            throw new Error(`${id} is a Stripe payment and Stripe is not the card processor now: handle it in the Stripe dashboard`);
        throw new Error(`No such Helcim payment: '${id}'`);
    }
    /** a hold that must outlast Helcim's 7-day preauth is charged now and refunded at release */
    const chargesInstead = (capture, md) => capture === 'manual' && Number(md.hold_days ?? 0) > window;
    const row = (key, kind, capture, amountCents, customerCode, description, metadata, cardToken = null) => {
        const heldAsCharge = capture !== 'verify' && chargesInstead(capture, metadata);
        return { id: newId(), key, kind, capture, status: 'requires_payment_method', amountCents, capturableCents: 0, capturedCents: 0, refundedCents: 0,
            metadata: { ...metadata, processor: 'helcim', ...(heldAsCharge ? { held_as_charge: 'true' } : {}) }, customerCode: customerCode || null, description,
            checkoutToken: null, secretToken: null, tokenAt: null, transactionId: null, captureTransactionId: null, cardToken, card: null, lastError: null,
            heldAsCharge, placedAt: null, createdAt: now() };
    };
    async function checkout(key, kind, capture, amountCents, customerCode, description, metadata) {
        const hit = await store.byKey(key);
        if (hit)
            return helcimIntent(await fresh(hit), window);
        const r = await session(row(key, kind, capture, amountCents, customerCode, description, metadata));
        await store.put(r);
        return helcimIntent(r, window);
    }
    /** a transaction Helcim approved, on its payment: the card, the token, and the state in Stripe's words */
    function settled(r, t) {
        if (String(t.status).toUpperCase() !== 'APPROVED')
            return { ...r, lastError: 'Your card was declined.' };
        const base = { ...r, transactionId: t.transactionId, cardToken: t.cardToken ?? r.cardToken, card: cardOf(t) ?? r.card, lastError: null, placedAt: now() };
        if (r.capture === 'verify')
            return { ...base, status: 'succeeded' };
        if (r.capture === 'manual')
            return { ...base, status: 'requires_capture', capturableCents: r.amountCents, capturedCents: r.heldAsCharge ? r.amountCents : 0 };
        return { ...base, status: 'succeeded', capturedCents: r.amountCents };
    }
    function expectedType(r) { return r.capture === 'verify' ? 'verify' : r.capture === 'manual' && !r.heldAsCharge ? 'preauth' : 'purchase'; }
    async function once(key, run) {
        const hit = await store.callGet(key);
        if (hit !== null && hit !== undefined)
            return hit;
        const out = await run();
        await store.callPut(key, out);
        return out;
    }
    async function refundTx(txId, amountCents, fullCents, key) {
        try {
            return await api.refund({ originalTransactionId: txId, amount: dollars(amountCents), ipAddress: ip, ecommerce: true }, key);
        }
        catch (e) {
            // a payment still in an open batch is reversed in full instead (no fee, it never settles)
            if (amountCents === fullCents && e instanceof HelcimError && e.status < 500)
                return api.reverse({ cardTransactionId: txId, ipAddress: ip, ecommerce: true }, `${key}:reverse`);
            throw e;
        }
    }
    const adapter = {
        name: 'helcim',
        mode: 'live',
        async createCustomer(r) {
            const code = `${prefix}${r.partyId.replace(/[^A-Za-z0-9]/g, '').slice(0, 20).toUpperCase()}`;
            return once(`customer:${code}`, async () => {
                try {
                    return { id: (await api.createCustomer({ customerCode: code, contactName: r.name || r.email, email: r.email })).customerCode || code };
                }
                catch (e) {
                    if (e instanceof HelcimError && /exist|taken|duplicate/i.test(e.message))
                        return { id: code };
                    throw e;
                }
            });
        },
        createIntent: (r) => checkout(r.idempotencyKey, 'checkout', r.capture ?? 'automatic', r.amountCents, r.customerId, r.description, r.metadata),
        createCardSetup: (r) => checkout(r.idempotencyKey, 'setup', 'verify', 0, r.customerId, r.description, r.metadata),
        async retrieveIntent(id) { return helcimIntent(await fresh(await must(id)), window); },
        async retrieveCardSetup(id) { return helcimIntent(await fresh(await must(id)), window); },
        // Helcim has no extended authorization: a hold is a 7-day preauth, so there is nothing to step down from
        async standardHold(id) { return helcimIntent(await must(id), window); },
        async confirmCheckout(id, message) {
            const r = await must(id);
            if (r.status !== 'requires_payment_method')
                return helcimIntent(r, window);
            const ok = await verifyCheckoutHash(message, r.secretToken ?? '');
            if (!ok)
                throw new Error('The card answer did not come from Helcim for this payment');
            // the browser's word is never taken for money: the transaction is read again from Helcim
            const t = await api.transaction(String(ok.data.transactionId ?? ''));
            if (t.type !== expectedType(r))
                throw new Error(`Helcim reports a ${t.type}, not the ${expectedType(r)} this payment asked for`);
            if (r.capture !== 'verify' && cents(t.amount) !== r.amountCents)
                throw new Error('Helcim reports another amount for this payment');
            const other = await store.byTransaction(t.transactionId);
            if (other && other.id !== r.id)
                throw new Error('This Helcim transaction is already recorded on another payment');
            const x = settled(r, t);
            await store.put(x);
            return helcimIntent(x, window);
        },
        async idForCheckout(t) { return t ? (await store.byCheckoutToken(t))?.id ?? null : null; },
        async renewCheckout(id) {
            const r = await must(id);
            if (r.status !== 'requires_payment_method')
                return helcimIntent(r, window);
            const x = await session(r);
            await store.put(x);
            return helcimIntent(x, window);
        },
        async reconcile(transactionId) {
            const t = await api.transaction(transactionId);
            let r = await store.byTransaction(t.transactionId);
            if (!r && String(t.status).toUpperCase() === 'APPROVED' && ['purchase', 'preauth', 'verify'].includes(t.type)) {
                // a modal paid but never confirmed by the browser: the one open session of this customer and amount in the last
                // 2 hours, and only when exactly one matches
                const open = (await store.openFor(t.customerCode || null, cents(t.amount), now() - 2 * 3600_000)).filter((x) => expectedType(x) === t.type);
                if (open.length === 1) {
                    r = settled(open[0], t);
                    await store.put(r);
                }
            }
            return r ? { intent: helcimIntent(r, window), tx: t } : { intent: null, tx: t };
        },
        async captureIntent(id, key, amountCents) {
            return once(`capture:${key}`, async () => {
                const r = await must(id);
                if (r.status === 'succeeded')
                    return helcimIntent(r, window);
                if (r.status !== 'requires_capture')
                    throw new Error(`This payment could not be captured because it has a status of ${r.status}.`);
                const amount = Math.min(amountCents ?? r.amountCents, r.amountCents);
                let x;
                if (r.heldAsCharge) {
                    const rest = r.amountCents - amount;
                    if (rest > 0 && r.transactionId)
                        await refundTx(r.transactionId, rest, r.amountCents, `${key}:rest`);
                    x = { ...r, status: 'succeeded', capturableCents: 0, capturedCents: amount, refundedCents: r.refundedCents + rest, amountCents: amount };
                }
                else {
                    const c = await api.capture({ preAuthTransactionId: r.transactionId, amount: dollars(amount), ipAddress: ip, ecommerce: true }, key);
                    if (String(c.status).toUpperCase() !== 'APPROVED')
                        throw new Error('Helcim did not capture this hold');
                    x = { ...r, status: 'succeeded', capturableCents: 0, capturedCents: amount, amountCents: amount, captureTransactionId: c.transactionId };
                }
                await store.put(x);
                return helcimIntent(x, window);
            });
        },
        async cancelIntent(id, key) {
            return once(`cancel:${key}`, async () => {
                const r = await must(id);
                if (r.status === 'canceled')
                    return helcimIntent(r, window);
                if (r.status === 'succeeded')
                    throw new Error('You cannot cancel this payment because it has a status of succeeded.');
                let note = null;
                if (r.status === 'requires_capture' && r.transactionId) {
                    if (r.heldAsCharge)
                        await refundTx(r.transactionId, r.amountCents, r.amountCents, `${key}:refund`);
                    else {
                        try {
                            await api.reverse({ cardTransactionId: r.transactionId, ipAddress: ip, ecommerce: true }, key);
                        }
                        catch (e) {
                            note = `Helcim did not reverse the hold (${e instanceof Error ? e.message.slice(0, 120) : 'error'}): it is never captured and lapses within 7 days`;
                        }
                    }
                }
                const x = { ...r, status: 'canceled', capturableCents: 0, refundedCents: r.heldAsCharge ? r.amountCents : r.refundedCents, lastError: note ?? r.lastError };
                await store.put(x);
                return helcimIntent(x, window);
            });
        },
        async chargeOffSession(r) {
            const hit = await store.byKey(r.idempotencyKey);
            if (hit)
                return helcimIntent(hit, window);
            const capture = r.capture ?? 'automatic';
            const base = row(r.idempotencyKey, 'charge', capture, r.amountCents, r.customerId, r.description, r.metadata, r.paymentMethodId);
            const body = { ipAddress: ip, ecommerce: false, currency: 'CAD', amount: dollars(r.amountCents), ...(r.customerId ? { customerCode: r.customerId } : {}),
                ...(o.terminalId ? { terminalId: o.terminalId } : {}), cardData: { cardToken: r.paymentMethodId } };
            let x;
            try {
                const t = capture === 'manual' && !base.heldAsCharge ? await api.preauth(body, r.idempotencyKey) : await api.purchase(body, r.idempotencyKey);
                x = settled(base, t);
            }
            catch (e) {
                if (!(e instanceof HelcimError) || e.status >= 500)
                    throw e;
                x = { ...base, lastError: e.message || 'Your card was declined.' };
            }
            await store.put(x);
            return helcimIntent(x, window);
        },
        async refund(r) {
            return once(`refund:${r.idempotencyKey}`, async () => {
                const p = r.paymentIntentId ? await must(r.paymentIntentId) : r.chargeId && /^\d+$/.test(r.chargeId) ? await store.byTransaction(Number(r.chargeId)) : null;
                if (!p)
                    throw new Error(r.paymentIntentId || r.chargeId ? `${r.paymentIntentId ?? r.chargeId} is not a Helcim payment: refund it where it was taken` : 'No payment to refund');
                if (p.status !== 'succeeded')
                    throw new Error(`This payment cannot be refunded because it has a status of ${p.status}.`);
                const tx = p.captureTransactionId ?? p.transactionId;
                if (!tx)
                    throw new Error('This payment has no Helcim transaction');
                if (r.amountCents > p.capturedCents - p.refundedCents)
                    throw new Error('Refund amount is greater than the charge.');
                const t = await refundTx(tx, r.amountCents, p.capturedCents - p.refundedCents, `refund:${r.idempotencyKey}`);
                const ok = String(t.status).toUpperCase() === 'APPROVED';
                if (ok)
                    await store.put({ ...p, refundedCents: p.refundedCents + r.amountCents });
                return { id: `hcr_${t.transactionId}`, status: ok ? 'succeeded' : 'failed', amountCents: r.amountCents, failureReason: ok ? null : 'Helcim declined the refund' };
            });
        },
        transaction: (id) => api.transaction(id),
        connectionTest: () => api.connectionTest(),
        async createConnectAccount() { throw notOnHelcim('A payout account'); },
        async retrieveConnectAccount() { throw notOnHelcim('A payout account'); },
        async createAccountLink() { throw notOnHelcim('Payout onboarding'); },
        async createLoginLink() { throw notOnHelcim('The payout dashboard'); },
        async createTransfer() { throw notOnHelcim('A payout'); },
        async reverseTransfer() { throw notOnHelcim('A payout reversal'); }
    };
    return adapter;
}
/** A store in memory, for tests and local work without a database. */
export function memoryHelcimStore() {
    const rows = new Map();
    const calls = new Map();
    const find = (p) => { for (const r of rows.values())
        if (p(r))
            return structuredClone(r); return null; };
    return {
        rows,
        async get(id) { return find((r) => r.id === id); },
        async byKey(key) { return find((r) => r.key === key); },
        async byTransaction(id) { return find((r) => r.transactionId === id || r.captureTransactionId === id); },
        async byCheckoutToken(t) { return find((r) => r.checkoutToken === t); },
        async openFor(code, amount, since) {
            return [...rows.values()].filter((r) => r.status === 'requires_payment_method' && r.amountCents === amount && (r.customerCode ?? null) === (code ?? null) && r.createdAt >= since)
                .sort((a, b) => b.createdAt - a.createdAt).map((r) => structuredClone(r));
        },
        async put(r) { rows.set(r.id, structuredClone(r)); },
        async callGet(k) { return calls.has(k) ? structuredClone(calls.get(k)) : null; },
        async callPut(k, v) { calls.set(k, structuredClone(v)); }
    };
}
/** The store in the business's database (sql/helcim.sql.tmpl), through the same rpc the kit flows use. */
export function dbHelcimStore(db) {
    const one = async (by, value) => ((await db.rpc('helcim_intent_find', { p_by: by, p_value: value })) ?? null);
    return {
        get: (id) => one('id', id),
        byKey: (key) => one('key', key),
        byTransaction: (id) => one('transaction', String(id)),
        byCheckoutToken: (t) => one('checkout', t),
        async openFor(code, amount, since) { return (await db.rpc('helcim_intent_open', { p_customer: code ?? '', p_amount: amount, p_since_ms: since })) ?? []; },
        async put(r) { await db.rpc('helcim_intent_put', { p_row: r }); },
        async callGet(k) { return (await db.rpc('helcim_call_get', { p_key: k })) ?? null; },
        async callPut(k, v) { await db.rpc('helcim_call_put', { p_key: k, p_result: v }); }
    };
}
