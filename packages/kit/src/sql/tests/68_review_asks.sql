-- review-asks.sql.tmpl: every customer is asked for a review (REQ-161)
select test.suite('kit review asks');
select test.mk_staff('ra_admin', 'admin'), test.mk_staff('ra_sales', 'sales');
create table test.ra_work (ref text, email text, done_at timestamptz, asked_at timestamptz, reviewed boolean default false, unhappy boolean default false);
create table test.ra_sent (ref text, step integer);
create or replace function app._review_work(p_since timestamptz) returns table (ref text, email text, done_at timestamptz, asked_at timestamptz, reviewed boolean) language sql stable as $$ select ref, email, done_at, asked_at, reviewed from test.ra_work where done_at >= p_since $$;
grant usage on schema test to kit_owner; grant select on test.ra_work to kit_owner; grant insert on test.ra_sent to kit_owner;
create table test.ra_link (ok boolean); insert into test.ra_link values (true); grant select on test.ra_link to kit_owner;
insert into test.ra_work values ('old', 'old@buyer.test', '2031-05-01', null, false, false), ('a', 'a@buyer.test', '2031-06-10', null, false, false), ('unhappy', 'b@buyer.test', '2031-06-10', null, false, true), ('none', null, '2031-06-10', null, false, false), ('back', 'back@buyer.test', '2031-06-10', null, false, false), ('own', 'own@buyer.test', '2031-06-10', '2031-06-11', false, false), ('done', 'd@buyer.test', '2031-06-10', null, true, false);
select app.email_suppress('back@buyer.test', 'bounce');
select app.review_asks('2031-06-12');
select test.eq('it arrives off: nobody is asked', (select count(*) from app.review_ask), 0::bigint);
select test.throws('only an Admin switches it on', $$select app.review_asks_switch(test.id('staff:ra_sales'), true)$$, '%Admin only%');
select app.review_asks_switch(test.id('staff:ra_admin'), true);
update app.review_ask_setting set since = '2031-06-01';
select app.review_asks('2031-06-12');
select test.eq('an ask that cannot be sent is not noted as asked', (select count(*) from app.review_ask where asked_at is not null and ref <> 'own'), 0::bigint);
create or replace function app._review_send(p_ref text, p_step integer) returns text language plpgsql as $$
declare u text := 'https://a.test/u?e=1&t=' || p_ref; v text;
begin
  insert into test.ra_sent values (p_ref, p_step);
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url)
    select w.email, 'How was it?', '<a href="' || replace(u, '&', '&amp;') || '">Unsubscribe</a>', case when (select ok from test.ra_link) then u else 'x' end, 'marketing', 'review_ask', u from test.ra_work w where w.ref = p_ref limit 1 returning id::text into v;
  return v;
end $$;
update test.ra_link set ok = false;
select app.review_asks('2031-06-12');
select test.eq('an ask without its unsubscribe link does not leave and is not noted', (select count(*) from app.review_ask where asked_at is not null and ref <> 'own') || '|' || (select count(*) from app.notification_outbox where template = 'review_ask'), '0|0');
update test.ra_link set ok = true;
select app.review_asks('2031-06-10 12:00+00');
select test.eq('not before its day', (select count(*) from test.ra_sent), 0::bigint);
select app.review_asks('2031-06-12'), app.review_asks('2031-06-12 01:00+00');
select test.eq('everybody is asked once, the unhappy one too; not who reviewed, not who our emails do not reach, nothing from before the switch', (select string_agg(ref || step, ',' order by ref) from test.ra_sent), 'a1,unhappy1');
select app.review_asks('2031-06-18 12:00+00');
select test.eq('who got the business''s own first ask gets only the reminder', (select string_agg(ref || step, ',' order by ref, step) from test.ra_sent where ref = 'own'), 'own2');
update test.ra_work set reviewed = true where ref = 'a';
select app.review_asks('2031-06-20'), app.review_asks('2031-06-21'), app.review_asks('2031-06-28');
select test.eq('one reminder to who did not answer, then nothing', (select string_agg(ref || step, ',' order by ref, step) from test.ra_sent), 'a1,own2,unhappy1,unhappy2');
insert into test.ra_work values ('late', 'late@buyer.test', '2031-06-02');
select app.review_asks('2031-06-28');
select test.eq('work of more than two weeks ago is not asked about any more', (select count(*) from test.ra_sent where ref = 'late'), 0::bigint);
update app.review_ask set done_at = now();
select test.eq('the count says who was left out and why', (select format('%s|%s', s ->> 'finished', s -> 'left_out') from app.review_asks_state() s), '7|{"no email address": 1, "our emails to this address come back": 1, "finished too long ago when it could be asked": 1}');

-- what the review of Jan 2 found
delete from app.review_ask where true; delete from test.ra_work where true; delete from test.ra_sent where true;
insert into test.ra_work values ('v1', 'Often@buyer.test', '2031-08-01'), ('v2', 'often@buyer.test', '2031-08-02'), ('v3', 'often@buyer.test', '2031-08-20'), ('v4', 'often@buyer.test', '2031-11-20'), ('un', 'un@buyer.test', '2031-08-01'), ('once', 'once@buyer.test', '2031-08-01');
select app.email_suppress('un@buyer.test', 'unsubscribe');
select app.review_asks('2031-08-04'), app.review_asks('2031-08-12'), app.review_asks('2031-08-22');
select test.eq('many visits, one ask and one reminder; who unsubscribed gets none', (select string_agg(ref || step, ',' order by ref, step) from test.ra_sent), 'once1,once2,v11,v12');
select test.eq('and the count says why', (select string_agg(ref || ': ' || left_out, ', ' order by ref) from app.review_ask where left_out is not null), 'un: unsubscribed, v2: asked already in the last 90 days, v3: asked already in the last 90 days');
select app.review_asks('2031-11-22');
select test.ok('after that time the same customer is asked again', exists (select 1 from test.ra_sent where ref = 'v4'));
-- one bad row: no reference at all
insert into test.ra_work values (null, 'bad@buyer.test', '2031-11-20'), ('good', 'good@buyer.test', '2031-11-21');
select app.review_asks('2031-11-23');
select test.ok('one bad row does not stop the others', exists (select 1 from test.ra_sent where ref = 'good'));
-- off for three months, and on again
select app.review_asks_switch(test.id('staff:ra_admin'), false);
insert into test.ra_work values ('gap', 'gap@buyer.test', '2031-12-01'), ('fresh', 'fresh@buyer.test', '2032-02-25');
select app.review_asks('2031-12-03');
select app.review_asks_switch(test.id('staff:ra_admin'), true, null, null, 120);
select app.review_asks('2032-03-01'), app.review_asks('2032-03-02');
select test.eq('off and on again: fresh work is asked about, older work is counted with the reason', (select string_agg(ref || step, ',') from test.ra_sent where ref in ('gap', 'fresh')) || '|' || (select left_out from app.review_ask where ref = 'gap'), 'fresh1|finished too long ago when it could be asked');
select test.eq('the Admin''s choice of days is kept', (select again_days from app.review_ask_setting), 120);
select test.eq('switched on again it still counts from the first day', (select since from app.review_ask_setting), '2031-06-01'::timestamptz);
