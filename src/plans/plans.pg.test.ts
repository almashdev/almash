import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRepo } from '../db/repo.ts';
import { postgresClient } from '../db/postgres.ts';
import { fakePayments } from '../payments/fake.ts';
import { payLinkFacts, paymentsDb, settlePayLink, type PaymentsDb } from '../payments/flows.ts';
import { planCharge, planPaid, renewDue, startPlanPurchase, type PlanCharger } from './run.ts';

// Plans end to end on the fake provider and the real SQL, on two connections at once. Runs with KIT_TEST_PGURL (npm run test:sql).
const url = process.env.KIT_TEST_PGURL;
test('plans: bought by pay link, renewed once whatever runs twice or crashes', { skip: !url && 'KIT_TEST_PGURL is not set' }, async (t) => {
  const sql = await postgresClient(url!, { max: 1, onnotice: () => {} }), sql2 = await postgresClient(url!, { max: 1, onnotice: () => {} });
  try {
    if (!(await sql.query<{ ok: boolean }>(`select to_regclass('app.plan_charge') is not null as ok`))[0]!.ok) { t.skip('the database has no kit templates'); return; }
    const a = paymentsDb(createRepo(sql)), b = paymentsDb(createRepo(sql2));
    // the fake numbers its intents from 1 again: the ones another test left in this database step aside
    for (const t of ['payment', 'payment_request']) await sql.query(`update app.${t} set intent_id = intent_id || '_' || left(gen_random_uuid()::text, 8) where intent_id like '%\\_fake\\_%'`);
    const p = fakePayments();
    const taken = (ref: string) => p.intents().filter((i) => i.metadata.reference === ref && i.status === 'succeeded').length;
    const last = async (subject: string) => (await sql.query<{ status: string; periods: number; number: string; charges: string; attempt: number }>(
      `select s.status, s.periods, c.number, c.attempt, (select count(*) from app.plan_charge k where k.subscription_id = s.id and k.status = 'paid')::text as charges
         from app.plan_subscription s join app.plan_charge c on c.subscription_id = s.id where s.subject = $1 order by c.period_no desc limit 1`, [subject]))[0]!;
    const monthUp = (subject: string) => sql.query(`update app.plan_subscription set anchor = now() - interval '1 month 1 minute', anchor_no = periods - 1, period_end = now() - interval '1 minute', claimed_at = null, next_try_at = null where subject = $1`, [subject]);
    const lease = (subject: string) => sql.query(`update app.plan_subscription set claimed_at = now() - interval '11 minutes' where subject = $1 and claimed_at is not null`, [subject]);
    const buy = async (name: string) => {
      const subject = randomUUID(), party = { id: randomUUID(), email: `${name}-${subject.slice(0, 6)}@example.test`, name: 'Pat Lee' };
      const s = await startPlanPurchase(p, a, { subject, plan: 'pro', party, brand: 'Shop' });
      assert.equal(s.paid, false); if (s.paid) throw new Error('unreachable');
      const facts = (await payLinkFacts(a, s.token))!;
      assert.deepEqual([facts.kind, Number(facts.amount_cents), facts.reference], ['charge', 1500, s.reference]);
      await p.confirm(facts.intent_id!, { number: '4242424242424242', name: 'Pat Lee' });
      assert.equal((await settlePayLink(p, a, facts)).ok, true);
      // the page and the webhook at once
      assert.deepEqual(await Promise.all([planPaid(a, s.reference), planPaid(b, s.reference)]), [true, true]);
      assert.deepEqual([(await last(subject)).status, taken(s.reference)], ['active', 1]);
      return subject;
    };
    assert.equal(await planPaid(a, 'ORDER-12'), false, 'another reference is not a plan');

    // two ticks at once over several renewals: each month is charged once
    const many = [await buy('m1'), await buy('m2'), await buy('m3'), await buy('m4')];
    for (const s of many) await monthUp(s);
    const slow: PlanCharger = async (d) => { await new Promise((r) => setTimeout(r, 15)); return planCharge(p, a)(d); };
    const slow2: PlanCharger = async (d) => { await new Promise((r) => setTimeout(r, 15)); return planCharge(p, b)(d); };
    const [x, y] = await Promise.all([renewDue(a, { charge: slow }), renewDue(b, { charge: slow2 })]);
    assert.equal(x.paid + y.paid, 4); assert.ok(x.paid > 0 && y.paid > 0, 'both ticks worked');
    for (const s of many) { const l = await last(s); assert.deepEqual([l.periods, l.charges, taken(l.number)], [2, '2', 1]); }

    // a crash after the provider took the money and before anything was written: the next tick asks with the same key
    const one = many[0]!; await monthUp(one);
    const dies: PaymentsDb = { rpc: (fn, args) => (fn === 'payment_record' ? Promise.reject(new Error('the process died')) : a.rpc(fn, args)) };
    await assert.rejects(a.rpc<unknown[]>('plan_renew_claim', { p_limit: 1 }).then((r) => planCharge(p, dies)((r as never[])[0]!)), /died/);
    let l = await last(one);
    assert.deepEqual([l.periods, taken(l.number)], [2, 1], 'the money moved, the database does not know');
    assert.equal((await renewDue(b, { charge: planCharge(p, b) })).paid, 0, 'the lease keeps other ticks away');
    await lease(one);
    assert.equal((await renewDue(b, { charge: planCharge(p, b) })).paid, 1);
    l = await last(one); assert.deepEqual([l.status, l.periods, l.attempt, taken(l.number)], ['active', 3, 1, 1], 'paid once');

    // a crash after the payment was recorded and before the result: the ledger settles it, no call to the provider
    const two = many[1]!; await monthUp(two);
    await planCharge(p, a)((await a.rpc<never[]>('plan_renew_claim', { p_limit: 1 }))[0]!);
    const calls = p.calls.length;
    assert.equal((await renewDue(b, { charge: planCharge(p, b) })).settled, 1);
    l = await last(two); assert.deepEqual([l.periods, taken(l.number), p.calls.length], [3, 1, calls]);

    // a provider that is down is no refusal; a bank's no is, and the retry has its own key
    const three = many[2]!; await monthUp(three);
    assert.equal((await renewDue(a, { charge: async () => { throw new Error('502'); } })).unknown, 1);
    l = await last(three); assert.deepEqual([l.status, l.attempt], ['active', 1]);
    await lease(three); p.offSessionDecline = 'Your card has insufficient funds.';
    assert.equal((await renewDue(a, { charge: planCharge(p, a) })).refused, 1);
    l = await last(three); assert.deepEqual([l.status, l.attempt, taken(l.number)], ['past_due', 2, 0]);
    p.offSessionDecline = null; await sql.query(`update app.plan_subscription set next_try_at = now() where subject = $1`, [three]);
    assert.equal((await renewDue(a, { charge: planCharge(p, a) })).paid, 1);
    l = await last(three); assert.deepEqual([l.status, l.periods, taken(l.number)], ['active', 3, 1]);

    // cards are off: plans still end and nothing is claimed
    await monthUp(many[3]!);
    assert.deepEqual(await renewDue(a, { charge: null }), { ended: 0, settled: 0, paid: 0, refused: 0, unknown: 0 });
    assert.equal((await last(many[3]!)).periods, 2);
    // two clicks on Upgrade at once leave one payment to pay: the older link is closed, and may be refused while it is being made
    const s = randomUUID(), party = { id: randomUUID(), email: 'two-clicks@example.test', name: 'Lee' };
    const both = await Promise.allSettled([a, b].map((db) => startPlanPurchase(p, db, { subject: s, plan: 'pro', party, brand: 'Shop' })));
    const made = both.flatMap((r) => (r.status === 'fulfilled' && !r.value.paid ? [r.value.reference] : []));
    assert.equal(new Set(made).size, 1);
    assert.equal((await sql.query<{ n: string }>(`select count(*)::text as n from app.payment_request where reference = $1 and status = 'open'`, [made[0]]))[0]!.n, '1');
  } finally { await sql.end(); await sql2.end(); }
});
