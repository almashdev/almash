import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRepo } from '../db/repo.ts';
import { postgresClient } from '../db/postgres.ts';
import { fakePayments } from './fake.ts';
import { applyEventOnce, captureHold, chargeCardOnFile, connectOnboarding, connectRefresh, createPayLink, holdCardOnFile, payLinkFacts, paymentsDb, releaseHold, renewHold, runPayouts, settlePayLink } from './flows.ts';
import { paymentEventCalls } from './steps.ts';

// The flows end to end: the fake provider on one side, the real SQL of sql/payments.sql.tmpl on the other, through the
// real driver. Runs when KIT_TEST_PGURL points at a database that has the kit templates (npm run test:sql runs it
// against the database it just built); skipped otherwise.
const url = process.env.KIT_TEST_PGURL;
test('payments and payouts end to end on the fake provider', { skip: !url && 'KIT_TEST_PGURL is not set' }, async (t) => {
  const sql = await postgresClient(url!, { max: 2, onnotice: () => {} });
  try {
    const has = await sql.query<{ ok: boolean }>(`select to_regclass('app.payout') is not null as ok`);
    if (!has[0]!.ok) { t.skip('the database has no kit templates'); return; }
    const db = paymentsDb(createRepo(sql));
    const p = fakePayments();
    const run = randomUUID().slice(0, 8), ref = (n: string) => `FLOW-${run}-${n}`;
    const staff = randomUUID(), party = { id: randomUUID(), email: `guest-${run}@example.test`, name: 'Pat Lee' }, host = { id: randomUUID(), email: `host-${run}@example.test`, name: 'Host' };
    await sql.query(`insert into app.staff (id, email, name, role, owner) values ($1, $2, 'Flow Tester', 'ops', true)`, [staff, `flow-${run}@example.test`]);
    const one = async <T,>(text: string, params: unknown[] = []) => (await sql.query<T>(text, params))[0]!;

    // a charge by pay link: the token is not in the database, the charge is authorized then captured, the link is paid once
    const link = await createPayLink(p, db, { staffId: staff, reference: ref('1'), party, kind: 'charge', amountCents: 7500 });
    assert.equal((await one<{ n: string }>(`select count(*)::text as n from app.payment_request where token_sha256 = $1 or reference = $1`, [link.token])).n, '0');
    assert.equal(await payLinkFacts(db, 'not-a-token'), null);
    const facts = (await payLinkFacts(db, link.token))!;
    assert.deepEqual([facts.kind, Number(facts.amount_cents), facts.status, facts.intent_id], ['charge', 7500, 'open', link.intentId]);
    assert.equal((await settlePayLink(p, db, facts)).ok, false, 'not confirmed yet');
    await p.confirm(link.intentId, { number: '4000056655665556' });
    const refused = await settlePayLink(p, db, facts, { acceptFunding: ['credit'] });
    assert.deepEqual([refused.ok, (refused as { reason: string }).reason], [false, 'card_not_accepted']);
    assert.equal((await p.retrieveIntent(link.intentId)).status, 'canceled', 'the debit card was never charged');
    const again = (await payLinkFacts(db, link.token))!;
    assert.notEqual(again.intent_id, link.intentId);
    await p.confirm(again.intent_id!, { number: '4242424242424242', name: 'Pat Lee' });
    const paid = await settlePayLink(p, db, again, { acceptFunding: ['credit'] });
    assert.equal(paid.ok, true);
    assert.equal((await settlePayLink(p, db, again)).ok, true, 'the webhook settling it again is a repeat');
    const row = await one<{ status: string; captured_cents: string; n: string }>(`select max(status) as status, sum(captured_cents)::text as captured_cents, count(*)::text as n from app.payment where reference = $1`, [ref('1')]);
    assert.deepEqual([row.status, row.captured_cents, row.n], ['succeeded', '7500', '1']);
    const card = await one<{ customer_id: string; method_id: string; card_last4: string }>(`select customer_id, method_id, card_last4 from app.payment_customer where party_id = $1`, [party.id]);
    assert.equal(card.card_last4, '4242');
    const onFile = { customerId: card.customer_id, paymentMethodId: card.method_id };

    // a link that closed while the card form was open: the authorization is let go, nothing is charged or recorded
    const old = await createPayLink(p, db, { staffId: staff, reference: ref('closed'), party, kind: 'charge', amountCents: 5100 });
    await p.confirm(old.intentId, { number: '4242424242424242', name: 'Pat Lee' });
    await sql.query(`update app.payment_request set status = 'canceled' where id = $1`, [old.id]);
    const gone = await settlePayLink(p, db, { id: old.id, kind: 'charge', intent_id: old.intentId });
    assert.deepEqual([gone.ok, (gone as { reason: string }).reason], [false, 'closed']);
    assert.equal((await p.retrieveIntent(old.intentId)).status, 'canceled', 'the card was never charged');
    assert.equal((await one<{ n: string }>(`select count(*)::text as n from app.payment where reference = $1`, [ref('closed')])).n, '0');

    // the webhook settles a link: the first delivery fails half way, so the event is not done and the next one settles it, once
    const wh = await createPayLink(p, db, { staffId: staff, reference: ref('hook'), party, kind: 'charge', amountCents: 4200 });
    await p.confirm(wh.intentId, { number: '4242424242424242', name: 'Pat Lee' });
    let broken = true;
    const flaky = { rpc: <T,>(fn: string, a?: Record<string, unknown>) => (broken && fn === 'payreq_settle' && (a!.p_intent as { status: string }).status === 'succeeded' ? Promise.reject(new Error('the database went away')) : db.rpc<T>(fn, a)) };
    const deliver = () => applyEventOnce(db, { id: `evt_hook_${run}`, type: 'payment_intent.amount_capturable_updated' }, async () => {
      const i = await p.retrieveIntent(wh.intentId);
      await db.rpc('payment_intent_event', { p: { id: i.id, status: i.status, amount: i.amountCents } });
      await settlePayLink(p, flaky, { id: wh.id, kind: 'charge', intent_id: wh.intentId });
    });
    const paidRows = () => one<{ n: string }>(`select count(*)::text as n from app.payment where reference = $1 and status = 'succeeded'`, [ref('hook')]);
    t.mock.method(console, 'error', () => undefined);
    assert.equal((await deliver()).status, 500);
    assert.deepEqual([(await p.retrieveIntent(wh.intentId)).status, (await paidRows()).n], ['succeeded', '0'], 'the money was taken and not recorded');
    broken = false;
    assert.deepEqual(await deliver(), { status: 200, body: { ok: true } });
    assert.deepEqual(await deliver(), { status: 200, body: { ok: true, repeat: true } });
    assert.equal((await paidRows()).n, '1');
    assert.equal(p.calls.filter((c) => c.op === 'capture' && c.key === `capture:${wh.intentId}`).length, 1, 'captured once');

    // one charge of the card on file for the balance and the fees; the same key again charges nothing more
    const c1 = await chargeCardOnFile(p, db, { reference: ref('1'), partyId: party.id, card: onFile, parts: [{ part: 'balance', openCents: 4000 }, { part: 'fees', openCents: 1000 }], description: 'Balance and fees', chargeKey: `${ref('1')}:balance` });
    const c2 = await chargeCardOnFile(p, db, { reference: ref('1'), partyId: party.id, card: onFile, parts: [{ part: 'balance', openCents: 4000 }, { part: 'fees', openCents: 1000 }], description: 'Balance and fees', chargeKey: `${ref('1')}:balance` });
    assert.equal(c1.ok && c2.ok && c1.paymentId === c2.paymentId, true);
    assert.equal(p.intents().filter((i) => i.amountCents === 5000).length, 1);
    assert.equal((await one<{ parts: string }>(`select string_agg(part || '=' || amount_cents, ',' order by part) as parts from app.payment_part where payment_id = $1`, [(c1 as { paymentId: string }).paymentId])).parts, 'balance=4000,fees=1000');
    p.offSessionDecline = 'Your card has insufficient funds.';
    const declined = await chargeCardOnFile(p, db, { reference: ref('1'), partyId: party.id, card: onFile, parts: [{ part: 'extra', openCents: 300 }], description: 'Extra', chargeKey: `${ref('1')}:extra` });
    assert.deepEqual([declined.ok, (declined as { message: string }).message], [false, 'Your card has insufficient funds.']);
    p.offSessionDecline = null;

    // a deposit hold on the card on file: extended, one per reference, captured in part, the second one voided
    const h = await holdCardOnFile(p, db, { reference: ref('1'), partyId: party.id, card: onFile, amountCents: 50000, extendedHold: true, holdKey: `${ref('1')}:deposit` });
    assert.equal(h.ok && h.extended, true);
    const h2 = await holdCardOnFile(p, db, { reference: ref('1'), partyId: party.id, card: onFile, amountCents: 50000, holdKey: `${ref('1')}:deposit-2` });
    assert.deepEqual([h2.ok, (h2 as { reason: string }).reason], [false, 'not_recorded']);
    assert.equal(p.intents().filter((i) => i.status === 'requires_capture').length, 1, 'the second authorization was voided: never two holds');
    const holdIntent = p.intents().find((i) => i.status === 'requires_capture')!;
    await captureHold(p, db, holdIntent.id, 12000);
    assert.deepEqual(await one(`select status, captured_cents::int as c from app.payment where intent_id = $1`, [holdIntent.id]), { status: 'succeeded', c: 12000 });
    // a hold taken again before the bank lets it go: the new one stands, the old one is let go, and never two in the books
    const r1 = await holdCardOnFile(p, db, { reference: ref('renew'), partyId: party.id, card: onFile, amountCents: 30000, holdKey: `${ref('renew')}:a` });
    assert.equal(r1.ok, true);
    const holds = () => sql.query<{ intent_id: string; status: string; amount_cents: string }>(`select intent_id, status, amount_cents::text from app.payment where reference = $1 order by created_at, amount_cents`, [ref('renew')]);
    const first = (await holds())[0]!.intent_id;
    const again2 = { reference: ref('renew'), partyId: party.id, card: onFile, amountCents: 35000, holdKey: `${ref('renew')}:b`, oldIntentId: first };
    assert.equal((await renewHold(p, db, again2)).ok, true);
    assert.deepEqual((await holds()).map((h) => [h.status, h.amount_cents]).sort(), [['authorized', '35000'], ['released', '30000']]);
    assert.equal((await p.retrieveIntent(first)).status, 'canceled');
    const second = (await holds()).find((h) => h.status === 'authorized')!.intent_id;
    // the swap refused by the books: the new hold is given back and the one in place stays
    const wrong = await renewHold(p, db, { ...again2, oldIntentId: first, holdKey: `${ref('renew')}:c` });
    assert.equal(wrong.ok, false);
    assert.equal((await p.retrieveIntent(second)).status, 'requires_capture');
    assert.equal((await holds()).filter((h) => h.status === 'authorized').length, 1);
    await releaseHold(p, db, second);

    const h3 = await holdCardOnFile(p, db, { reference: ref('2'), partyId: party.id, card: onFile, amountCents: 20000, holdKey: `${ref('2')}:deposit` });
    assert.equal(h3.ok, true);
    await releaseHold(p, db, p.intents().find((i) => i.status === 'requires_capture')!.id);
    assert.equal((await one<{ n: string }>(`select count(*)::text as n from app.payment where reference = $1 and status = 'released'`, [ref('2')])).n, '1');

    // Connect: onboarding, a payout held for its window, sent once, not sent again by a second tick
    const ob = await connectOnboarding(p, db, { party: host, refreshUrl: 'https://s.test/r', returnUrl: 'https://s.test/done' });
    assert.match(ob.url, /connect\.example\.test/);
    const source = (await one<{ id: string }>(`select id from app.payment where reference = $1 and kind = 'charge' and amount_cents = 7500`, [ref('1')])).id;
    const payout = await db.rpc<string>('payout_queue', { p: { party_id: host.id, reference: ref('1'), amount_cents: 6375, source_payment: source, hold: '3 days' } });
    assert.deepEqual(await runPayouts(p, db), { sent: 0, failed: 0, errors: [] }, 'inside the hold window nothing is sent');
    await sql.query(`update app.payout set eligible_at = now() - interval '1 minute' where id = $1`, [payout]);
    assert.equal((await runPayouts(p, db)).sent, 0, 'the account is not onboarded yet');
    await p.completeOnboarding(ob.accountId);
    assert.deepEqual(await connectRefresh(p, db, ob.accountId), { payoutsEnabled: true, currentlyDue: [] });
    p.balanceCents = 100;
    const short = await runPayouts(p, db);
    assert.deepEqual([short.sent, short.failed], [0, 1]); assert.match(short.errors[0]!.error, /insufficient available funds/);
    assert.equal((await one<{ status: string }>(`select status from app.payout where id = $1`, [payout])).status, 'pending');
    p.balanceCents = null;
    await sql.query(`update app.payout set eligible_at = now() - interval '1 minute' where id = $1`, [payout]);
    assert.equal((await runPayouts(p, db)).sent, 1);
    assert.equal((await runPayouts(p, db)).sent, 0);
    assert.deepEqual(p.transfers().map((x) => [x.amountCents, x.metadata.payout_id]), [[6375, payout]]);
    assert.equal((await one<{ status: string }>(`select status from app.payout where id = $1`, [payout])).status, 'sent');

    // a webhook's calls run as they are (objects reach SQL as jsonb objects)
    for (const c of paymentEventCalls({ type: 'charge.refunded', data: { object: { object: 'charge', id: 'ch_none', payment_intent: again.intent_id, amount_refunded: 7500 } } })) await db.rpc(c.fn, c.args);
    assert.equal((await one<{ r: string }>(`select refunded_cents::text as r from app.payment where id = $1`, [source])).r, '7500');
    assert.equal(await db.rpc('payment_event_once', { p_id: `evt_${run}`, p_type: 'x' }), true); assert.equal(await db.rpc('payment_event_once', { p_id: `evt_${run}`, p_type: 'x' }), false);
  } finally { await sql.end(); }
});
