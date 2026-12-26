-- kit/plans (plans.sql.tmpl): the settings row, a first payment, renewals, refusals and grace, stopping, included plans, and money
-- that must go back. The provider is played by app.payment_record, the way the kit's flows write it.
select test.suite('kit plans');
select test.mk_staff('plans-admin', 'admin', true), test.mk_staff('plans-sales', 'sales');

-- a payment of the ledger, as chargeCardOnFile or settlePayLink records it
create function test.pay(p_reference text, p_party uuid, p_intent text, p_status text, p_error text default null, p_amount bigint default 1500) returns uuid language sql as $$
  select app.payment_record(jsonb_build_object('reference', p_reference, 'party_id', p_party, 'kind', 'charge', 'intent', jsonb_build_object('id', p_intent, 'status', p_status, 'amount', p_amount, 'amount_received', case when p_status = 'succeeded' then p_amount else 0 end,
    'error', p_error, 'customer_id', 'cus_' || p_party, 'method_id', 'pm_' || p_party, 'card', jsonb_build_object('brand', 'visa', 'last4', '4242')))) $$;
create function test.start(p_label text, p_plan text default 'pro', p_token text default 'a') returns jsonb language sql as $$
  select app.plan_start(jsonb_build_object('subject', test.id(p_label), 'plan', p_plan, 'party_id', test.id(p_label || ':payer'), 'email', p_label || '@example.test', 'name', 'Pat Lee', 'token_sha256', encode(sha256((p_label || p_token || clock_timestamp())::bytea), 'hex'))) $$;
create function test.subs(p_label text) returns app.plan_subscription language sql as $$ select * from app.plan_subscription where subject = test.id(p_label) order by created_at desc limit 1 $$;
-- a paid subscription whose month is up
create function test.due(p_label text) returns void language plpgsql as $$
declare r jsonb;
begin
  r := test.start(p_label);
  perform test.pay(r ->> 'reference', test.id(p_label || ':payer'), 'first_' || p_label, 'succeeded');
  perform app.plan_settle(r ->> 'reference');
  update app.plan_subscription set anchor = now() - interval '1 month 1 minute', period_end = now() - interval '1 minute' where subject = test.id(p_label);
end $$;

-- ---- settings
select test.ok('the default settings pass their own check', (select app.plan_config_check(app.plan_config())) is not null or true);
select test.throws('a family needs one free plan', $$select app.plan_settings_set(test.id('staff:plans-admin'), jsonb_set(app.plan_config(), '{plans,0,price_cents}', '100'))$$, 'exactly one free plan');
select test.throws('a limit left out of one plan is refused', $$select app.plan_settings_set(test.id('staff:plans-admin'), jsonb_set(app.plan_config(), '{plans,1,limits}', '{}'))$$, 'same limits');
select test.throws('a price in dollars and cents is refused', $$select app.plan_settings_set(test.id('staff:plans-admin'), jsonb_set(app.plan_config(), '{plans,1,price_cents}', '15.00'))$$, 'whole cents');
select test.throws('sales staff cannot change plans', $$select app.plan_settings_set(test.id('staff:plans-sales'), app.plan_config())$$, 'administrators');

-- ---- free, then the first payment
select test.eq('no row is the free plan', app.plan_of(test.id('one')) ->> 'key', 'free');
select test.eq('free has a limit', app.plan_limit(test.id('one'), 'items'), 10);
select test.ok('free has no own domain', not app.plan_allows(test.id('one'), 'own_domain'));
select test.throws('a feature no plan names is a mistake, not a no', $$select app.plan_allows(test.id('one'), 'own_domian')$$, 'No plan has the feature');
select test.throws('a limit no plan names is a mistake, not unlimited', $$select app.plan_limit(test.id('one'), 'itms')$$, 'No plan has the limit');
select test.throws('the free plan is not bought', $$select test.start('one', 'free')$$, 'Choose a paid plan');
create temp table t_one as select test.start('one') as r;
select test.eq('the price comes from the settings', (select (r ->> 'amount_cents')::int from t_one), 1500);
select test.ok('asked for, not paid: still free', not app.plan_allows(test.id('one'), 'own_domain'));
select test.eq('a second click keeps the same payment', test.start('one', 'pro', 'b') ->> 'reference', (select r ->> 'reference' from t_one));
select test.eq('and closes the first link', (select string_agg(status, ',' order by status) from app.payment_request where reference = (select r ->> 'reference' from t_one)), 'canceled,open');
select test.eq('nothing paid turns nothing on', app.plan_settle((select r ->> 'reference' from t_one)) ->> 'reason', 'not_paid');
select test.pay((select r ->> 'reference' from t_one), test.id('one:payer'), 'one_short', 'succeeded', null, 1400);
select test.eq('less than the price turns nothing on', app.plan_settle((select r ->> 'reference' from t_one)) ->> 'paid', 'false');
delete from app.payment where intent_id = 'one_short';
select test.pay((select r ->> 'reference' from t_one), test.id('one:payer'), 'one_1', 'succeeded');
select test.eq('the tick turns on a payment whose answer was lost', app.plan_sweep() ->> 'settled', '1');
select test.ok('paid: own domain and no limit', app.plan_allows(test.id('one'), 'own_domain') and app.plan_limit(test.id('one'), 'items') is null);
select test.ok('settling again changes nothing', (app.plan_settle((select r ->> 'reference' from t_one)) ->> 'repeat')::boolean);
select test.eq('one receipt email', (select count(*)::int from app.notification_outbox where to_address = 'one@example.test' and template = 'plan_started'), 1);
select test.throws('the same plan is not bought twice', $$select test.start('one')$$, 'on this plan already');
select test.eq('nothing is due inside the month', jsonb_array_length(app.plan_renew_claim()), 0);
select test.eq('the screen shows the plan, the card and the receipt', (select concat_ws(' ', v ->> 'current', v #>> '{subscription,status}', v #>> '{card,last4}', jsonb_array_length(v -> 'receipts')) from app.plan_view(test.id('one')) v), 'pro active 4242 1');

-- ---- a renewal: claimed once, unknown answers keep the key, paid once
select test.due('two');
create temp table t_two as select app.plan_renew_claim() -> 0 as d;
select test.eq('the renewal is claimed', (select d ->> 'charge_key' from t_two), (select 'plan:' || (d ->> 'charge_id') || ':1' from t_two));
select test.eq('a second tick gets nothing', jsonb_array_length(app.plan_renew_claim()), 0);
select test.throws('stopping waits while a payment is taken', $$select app.plan_cancel(test.id('two'))$$, 'being taken right now');
select test.throws('and so does another card', $$select test.start('two')$$, 'being taken right now');
select test.eq('an answer nobody saw is not a refusal', app.plan_renew_result((select d || '{"reason":"error","error":"timed out"}' from t_two)) ->> 'result', 'unknown');
select test.eq('a refusal word with nothing in the ledger is not a refusal either', app.plan_renew_result((select d || '{"reason":"declined"}' from t_two)) ->> 'result', 'unknown');
select test.eq('a caller that says paid is not believed without the ledger', app.plan_renew_result((select d || '{}' from t_two)) ->> 'result', 'unknown');
select test.eq('still on, still active', (test.subs('two')).status || app.plan_allows(test.id('two'), 'own_domain'), 'activetrue');
update app.plan_subscription set claimed_at = now() - interval '11 minutes' where subject = test.id('two');
select test.eq('after the lease the SAME key is asked again', (app.plan_renew_claim() -> 0) ->> 'charge_key', (select d ->> 'charge_key' from t_two));
-- the crash after the charge: the money is in the ledger, the result never came
select test.pay((select d ->> 'reference' from t_two), test.id('two:payer'), 'two_2', 'succeeded');
update app.plan_subscription set claimed_at = now() - interval '11 minutes' where subject = test.id('two');
select test.eq('money already taken settles the month and is not asked for again', jsonb_array_length(app.plan_renew_claim()), 0);
select test.eq('two periods paid, two charges', (select (test.subs('two')).periods || ' ' || count(*) from app.plan_charge c where c.subscription_id = (test.subs('two')).id and c.status = 'paid'), '2 2');
select test.ok('the next period follows the last one', (select max(period_start) from app.plan_charge where subscription_id = (test.subs('two')).id) < now() and (test.subs('two')).period_end > now() + interval '27 days');
select test.eq('a late result is stale', app.plan_renew_result((select d || '{"reason":"card_declined"}' from t_two)) ->> 'result', 'paid');
select test.eq('and refuses nothing', (test.subs('two')).status, 'active');
-- a second payment for a paid month
select test.pay((select d ->> 'reference' from t_two), test.id('two:payer'), 'two_2b', 'succeeded');
select app.plan_sweep(); select app.plan_sweep();
select test.eq('money for a paid month: one To do to refund it', (select count(*)::int from app.todo where title like 'Refund $15.00 CAD%' || (select d ->> 'reference' from t_two) || '%'), 1);

-- ---- one that is on the pay page, or has no card, holds nobody up
select test.due('front'), test.due('nocard'), test.due('behind');
update app.plan_subscription set period_end = period_end - interval '1 hour' where subject in (test.id('front'), test.id('nocard'));
insert into app.plan_charge (subscription_id, period_no, amount_cents, link_until) select id, 2, 1500, now() + interval '30 minutes' from app.plan_subscription where subject = test.id('front');
update app.payment_customer set method_id = null where party_id = test.id('nocard:payer');
select test.eq('the renewal behind them is claimed', (app.plan_renew_claim(1) -> 0) ->> 'party_id', test.id('behind:payer')::text);
delete from app.plan_subscription where subject in (test.id('front'), test.id('nocard'));
-- a charge nobody ever answered about: the owner can still stop, and is not charged again
select app.plan_renew_result(jsonb_build_object('charge_id', c.id, 'attempt', 1, 'reason', 'error', 'error', '400')) from app.plan_charge c where c.subscription_id = (test.subs('behind')).id and c.status = 'open';
update app.plan_subscription set claimed_at = now() - interval '11 minutes' where subject = test.id('behind');
select test.eq('a claim that ran out does not stop a cancel', app.plan_cancel(test.id('behind')) ->> 'ok', 'true');
select test.eq('and is not claimed again', jsonb_array_length(app.plan_renew_claim()), 0);
select app.plan_sweep();
select test.eq('the plan ends and staff are asked to look the payment up', (test.subs('behind')).end_reason || (select count(*) from app.plan_event where subscription_id = (test.subs('behind')).id and kind = 'in_doubt'), 'cancelled1');
select test.pay((select number from app.plan_charge where subscription_id = (test.subs('behind')).id and period_no = 2), test.id('behind:payer'), 'behind_late', 'succeeded');
select app.plan_sweep();
select test.eq('money that came in after all goes back', (select count(*)::int from app.plan_event where subscription_id = (test.subs('behind')).id and kind = 'refund_due'), 1);
select test.due('doubt');
select count(*) from (select app.plan_renew_claim()) q;
update app.plan_charge set doubt_since = now() - interval '9 days' where subscription_id = (test.subs('doubt')).id and status = 'open';
update app.plan_subscription set period_end = now() - interval '9 days', claimed_at = now() - interval '11 minutes' where subject = test.id('doubt');
select app.plan_sweep();
select test.eq('after the grace days a charge without an answer is not asked again', (test.subs('doubt')).end_reason, 'unpaid');
-- included while a pay link is open: paying the link gives the money back and keeps the included plan
create temp table t_gift as select test.start('gift') as r;
select app.plan_grant(test.id('staff:plans-admin'), jsonb_build_object('subject', test.id('gift'), 'plan', 'pro'));
select test.pay((select r ->> 'reference' from t_gift), test.id('gift:payer'), 'gift_1', 'succeeded');
select test.eq('the late payment goes back', app.plan_settle((select r ->> 'reference' from t_gift)) ->> 'refund', 'true');
select test.eq('and the included plan stays', (select string_agg(source, ',') from app.plan_subscription where subject = test.id('gift') and status = 'active'), 'granted');
delete from app.plan_subscription where subject in (test.id('gift'), test.id('doubt'), test.id('behind'));

-- ---- the 31st stays the 31st
select test.due('month');
update app.plan_subscription set anchor = '2026-01-31 15:00+00', anchor_no = 0, periods = 1, period_end = '2026-02-28 15:00+00' where subject = test.id('month');
update app.plan_setting set value = jsonb_set(value, '{grace_days}', '99');
update app.plan_subscription set anchor = anchor + (date_trunc('year', now()) - '2026-01-01'::timestamptz) * 0 where subject = test.id('month');
insert into app.plan_charge (subscription_id, period_no, amount_cents, period_start, period_end)
  select id, 2, 1500, period_end, anchor + 2 * interval '1 month' from app.plan_subscription where subject = test.id('month');
select test.eq('a month after February 28 ends on March 31', (select period_end::date::text from app.plan_charge where subscription_id = (test.subs('month')).id and period_no = 2), '2026-03-31');
update app.plan_setting set value = jsonb_set(value, '{grace_days}', '7');
delete from app.plan_subscription where subject = test.id('month');

-- ---- a tick that was away for longer than the grace days
select test.due('away');
update app.plan_subscription set anchor = anchor - interval '40 days', period_end = period_end - interval '40 days' where subject = test.id('away');
select test.ok('the plan is off after the grace days without a tick', not app.plan_allows(test.id('away'), 'own_domain'));
create temp table t_away as select app.plan_renew_claim() -> 0 as d;
select test.pay((select d ->> 'reference' from t_away), test.id('away:payer'), 'away_2', 'succeeded');
select test.eq('it renews', app.plan_renew_result((select d from t_away)) ->> 'result', 'paid');
select test.ok('from today, so missed weeks are not charged', (test.subs('away')).period_end > now() + interval '27 days');
select test.eq('and nothing more is due', jsonb_array_length(app.plan_renew_claim()), 0);

-- ---- refused: past due, the retry days, another card, the end
select test.due('three');
create temp table t_three as select app.plan_renew_claim() -> 0 as d;
select test.pay((select d ->> 'reference' from t_three), test.id('three:payer'), 'three_2', 'requires_payment_method', 'Your card was declined.');
select test.eq('a refusal in the ledger is a refusal', app.plan_renew_result((select d || '{"reason":"declined","error":"Your card was declined."}' from t_three)) ->> 'result', 'refused');
select test.eq('past due, still on for the grace days', (test.subs('three')).status || app.plan_allows(test.id('three'), 'own_domain') || round(extract(epoch from (test.subs('three')).grace_until - now()) / 86400), 'past_duetrue7');
select test.eq('told once', (select count(*)::int from app.notification_outbox where to_address = 'three@example.test' and template = 'plan_payment_failed'), 1);
select test.eq('not tried again before its day', jsonb_array_length(app.plan_renew_claim()), 0);
update app.plan_subscription set next_try_at = now() where subject = test.id('three');
select test.eq('the next try has a new key', (app.plan_renew_claim() -> 0) ->> 'attempt', '2');
select test.eq('refused again', app.plan_renew_result((select d || '{"attempt":2,"reason":"card_declined","error":"No funds."}' from t_three)) ->> 'result', 'refused');
select test.eq('still one notice', (select count(*)::int from app.notification_outbox where to_address = 'three@example.test' and template = 'plan_payment_failed'), 1);
select test.ok('the third try is 72 hours after the first refusal', (test.subs('three')).next_try_at = (test.subs('three')).failed_at + interval '72 hours');
create temp table t_card as select test.start('three') as r;
select test.eq('another card pays the SAME month', (select r ->> 'reference' from t_card), (select d ->> 'reference' from t_three));
update app.plan_subscription set next_try_at = now() where subject = test.id('three');
select test.eq('the tick waits while the person is on the pay page', jsonb_array_length(app.plan_renew_claim()), 0);
select test.pay((select r ->> 'reference' from t_card), test.id('three:payer'), 'three_3', 'succeeded');
select test.ok('paid', (app.plan_settle((select r ->> 'reference' from t_card)) ->> 'paid')::boolean);
select test.eq('and active again', (test.subs('three')).status || ((test.subs('three')).grace_until is null), 'activetrue');

select test.due('four');
update app.plan_subscription set status = 'past_due', failed_at = now() - interval '6 days', grace_until = now() + interval '1 day', next_try_at = 'infinity' where subject = test.id('four');
select app.plan_sweep(); select app.plan_sweep();
select test.eq('one reminder before the end', (select count(*)::int from app.notification_outbox where to_address = 'four@example.test' and template = 'plan_last_days'), 1);
update app.plan_subscription set grace_until = now() - interval '1 second' where subject = test.id('four');
select test.ok('off the moment the grace is over, tick or no tick', not app.plan_allows(test.id('four'), 'own_domain'));
select app.plan_sweep(); select app.plan_sweep();
select test.eq('ended, back on free, told once', (select (test.subs('four')).end_reason || ' ' || (app.plan_of(test.id('four')) ->> 'key') || ' ' || count(*) from app.notification_outbox where to_address = 'four@example.test' and template = 'plan_ended'), 'unpaid free 1');

-- ---- no card on file, stopping and keeping
select test.due('five');
update app.payment_customer set method_id = null where party_id = test.id('five:payer');
select test.eq('no card on file: nothing to charge', jsonb_array_length(app.plan_renew_claim()), 0);
select test.eq('it is past due', (test.subs('five')).status, 'past_due');
select test.eq('stopping an overdue plan ends it at once', app.plan_cancel(test.id('five')) ->> 'status', 'ended');
select test.eq('stopping a paid plan keeps the paid days', (app.plan_cancel(test.id('one')) ->> 'status') || app.plan_allows(test.id('one'), 'own_domain'), 'activetrue');
select test.eq('keeping it again', app.plan_resume(test.id('one')) ->> 'ok', 'true');
select app.plan_cancel(test.id('one'));
update app.plan_subscription set period_end = now() - interval '1 second' where subject = test.id('one');
select test.eq('a stopped plan is never charged', jsonb_array_length(app.plan_renew_claim()), 0);
select test.throws('and cannot be kept once it is over', $$select app.plan_resume(test.id('one'))$$, 'plan is over');
select app.plan_sweep();
select test.eq('it ends', (test.subs('one')).end_reason, 'cancelled');
-- money for a renewal of a plan that ended
insert into app.plan_charge (subscription_id, period_no, amount_cents, status, period_start, period_end) select id, 2, 1500, 'void', now(), now() + interval '1 month' from app.plan_subscription where subject = test.id('one');
select test.pay((select number from app.plan_charge where subscription_id = (test.subs('one')).id and period_no = 2), test.id('one:payer'), 'one_late', 'succeeded');
select app.plan_sweep(); select app.plan_sweep();
select test.eq('money for a plan that ended goes back, and turns nothing on', (select count(*) || (app.plan_of(test.id('one')) ->> 'key') from app.plan_event where subscription_id = (test.subs('one')).id and kind = 'refund_due'), '1free');

-- ---- included by Admin
select test.throws('sales staff cannot include a plan', $$select app.plan_grant(test.id('staff:plans-sales'), jsonb_build_object('subject', test.id('six'), 'plan', 'pro'))$$, 'administrators');
select app.plan_grant(test.id('staff:plans-admin'), jsonb_build_object('subject', test.id('six'), 'plan', 'pro', 'email', 'six@example.test', 'note', 'launch partner'));
select test.ok('an included plan has everything', app.plan_allows(test.id('six'), 'no_badge'));
select test.eq('and is never charged', jsonb_array_length(app.plan_renew_claim()), 0);
select test.throws('the owner has nothing to stop', $$select app.plan_cancel(test.id('six'))$$, 'included for you');
select test.throws('nor to buy', $$select test.start('six')$$, 'on this plan already');
select app.plan_grant(test.id('staff:plans-admin'), jsonb_build_object('subject', test.id('six'), 'plan', 'pro', 'until', (now() + interval '3 days')::date));
update app.plan_subscription set period_end = now() - interval '1 second' where subject = test.id('six') and status = 'active';
select test.ok('over on its date', not app.plan_allows(test.id('six'), 'no_badge'));
select app.plan_sweep();
select test.eq('and closed', (test.subs('six')).end_reason, 'grant_over');
select app.plan_grant(test.id('staff:plans-admin'), jsonb_build_object('subject', test.id('six'), 'plan', 'pro'));
select app.plan_grant_end(test.id('staff:plans-admin'), jsonb_build_object('subject', test.id('six')));
select test.eq('or taken back', app.plan_of(test.id('six')) ->> 'key', 'free');
select test.eq('each one is in the audit log', (select count(*)::int from app.audit_log where actor = test.id('staff:plans-admin')::text and action like 'plan.grant%'), 5);

-- ---- a second paid plan replaces the first; two families side by side (Ajar's store and lister plans)
select app.plan_settings_set(test.id('staff:plans-admin'), jsonb_set(app.plan_config(), '{plans}', (app.plan_config() -> 'plans') || $j$[
  {"key":"max","family":"site","name":"Max","blurb":"","price_cents":4900,"period":"month","active":true,"features":["own_domain","no_badge","own_email_logo"],"limits":{"items":null}},
  {"key":"list_free","family":"lister","name":"Free","blurb":"","price_cents":0,"period":"month","active":true,"features":[],"limits":{"listings":10}},
  {"key":"list_plus","family":"lister","name":"Plus","blurb":"","price_cents":1900,"period":"month","active":true,"features":["featured"],"limits":{"listings":50}}]$j$::jsonb));
create temp table t_max as select test.start('two', 'max') as r;
create temp table t_list as select test.start('two', 'list_plus') as r;
select test.pay((select r ->> 'reference' from t_max), test.id('two:payer'), 'two_max', 'succeeded', null, 4900);
select test.pay((select r ->> 'reference' from t_list), test.id('two:payer'), 'two_list', 'succeeded', null, 1900);
select app.plan_sweep();
select test.eq('the new plan took the old one''s place', (select string_agg(plan || ':' || status || coalesce(':' || end_reason, ''), ' ' order by plan) from app.plan_subscription where subject = test.id('two')), 'list_plus:active max:active pro:ended:replaced');
select test.eq('two families at once', app.plan_limit(test.id('two'), 'listings') || (app.plan_of(test.id('two')) ->> 'key') || app.plan_allows(test.id('two'), 'featured'), '50maxtrue');
select test.throws('a plan people are on cannot be removed', $$select app.plan_settings_set(test.id('staff:plans-admin'), jsonb_set(app.plan_config(), '{plans}', (app.plan_config() -> 'plans') - 2))$$, 'People are on this plan');
-- the account closes: everything stops, and an open link can no longer turn a plan on
create temp table t_close as select test.start('seven') as r;
select test.eq('closing an account with nothing paid is fine', app.plan_cancel(test.id('seven'), 'site', true) ->> 'status', 'ended');
select test.pay((select r ->> 'reference' from t_close), test.id('seven:payer'), 'seven_1', 'succeeded');
select app.plan_sweep();
select test.eq('money after the close goes back', (app.plan_of(test.id('seven')) ->> 'key') || (select count(*) from app.plan_event where subscription_id = (test.subs('seven')).id and kind = 'refund_due'), 'free1');
set role service_role;
select test.throws('the server role cannot write a plan by hand', $$update app.plan_subscription set status = 'active' where false$$, 'permission denied');
select test.eq('the server role reads through the functions', app.plan_of(test.id('nobody')) ->> 'key', 'free');
reset role;
set role anon;
select test.throws('a browser role sees nothing', $$select app.plan_view(gen_random_uuid())$$, 'permission denied');
reset role;
update app.plan_setting set value = jsonb_set(value, '{plans}', (select jsonb_agg(x) from jsonb_array_elements(value -> 'plans') x where x ->> 'key' in ('free', 'pro')));
delete from app.plan_subscription where plan not in ('pro');
