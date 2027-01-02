-- kit greeting-partners: suppliers get the words of the day only, and a customer never two offers within two days.
select app.text_stops_set('[]');
select test.suite('kit greeting partners');
create function pg_temp.at(p text) returns timestamptz language sql as $$ select p::timestamp at time zone 'America/Toronto' $$;
delete from app.fx_greet where true; delete from app.greeting_send where true; delete from app.greeting_run where true;
insert into app.fx_greet (email, name) values ('cust@example.test', 'Cass Customer'), ('both@example.test', 'Bo Both'), ('busy@example.test', 'Busy');
insert into app.contact_consent (email, brand_id, channel, status, basis, at) select e, 'greet', 'email', 'granted', 'express', now() - interval '9 days' from unnest(array['cust@example.test', 'both@example.test', 'busy@example.test']) e;
insert into app.fx_partner values ('Print@example.test', 'Pia Printer'), ('both@example.test', 'Bo Both'), ('gone@example.test', 'Gone'), ('nomail@example.test', 'No Mail'), (null, 'No Address');
insert into app.contact_consent (email, brand_id, channel, status, basis, at) values ('nomail@example.test', 'greet', 'email', 'withdrawn', 'express', now() - interval '3 days');
insert into app.email_suppression (address, reason) values ('gone@example.test', 'unsubscribe') on conflict do nothing;
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, created_at) values ('Busy@example.test', 'New', 'x', 'x', 'marketing', 'news', 'https://example.test/u', pg_temp.at('2035-12-23 11:00'));
update app.greeting_settings set enabled = true, points = 50, discount_bps = 500;
create or replace function app.greeting_points(p_email text, p_points integer, p_key text, p_note text) returns integer language sql security definer set search_path = app, pg_temp as $$ select p_points $$;

select test.eq('rested: not one day after an offer', app.marketing_rested('busy@example.test', pg_temp.at('2035-12-24 11:00')), false);
select test.eq('rested: two days later again', app.marketing_rested('busy@example.test', pg_temp.at('2035-12-25 11:01')), true);
select test.eq('rested: somebody never written to', app.marketing_rested('nobody@example.test'), true);
update app.greeting_date set on_date = '2035-12-24' where code = 'christmas' and on_date = '2035-12-25';
delete from app.greeting_date where code <> 'christmas' and on_date = '2035-12-24';
select app.greeting_open(pg_temp.at('2035-12-24 10:30'));
select test.eq('the run holds customers and suppliers, each once, without those who said no', (select string_agg(w.email || case when w.partner then ' partner' else '' end, ', ' order by w.email) from app.greeting_send w),
  'both@example.test, busy@example.test, cust@example.test, print@example.test partner');
create temp table g as select x from jsonb_array_elements(app.greeting_next(25, pg_temp.at('2035-12-24 10:31'))) x;
select test.eq('a customer with an offer yesterday waits for another day', (select w.status || ': ' || w.reason from app.greeting_send w where w.email = 'busy@example.test'), 'skipped: another offer went to them in the last two days');
select test.eq('a supplier gets no points and no code', (select (x ->> 'name') || ' ' || (x ->> 'points') || ' ' || (x ->> 'offer') || ' ' || (x ->> 'partner') from g where x ->> 'email' = 'print@example.test'), 'Pia 0 {} true');
select test.ok('a customer keeps the gift, also one who supplies us too', (select count(*) = 2 and bool_and((x ->> 'points')::integer = 50 and x -> 'offer' ? 'code') from g where not (x ->> 'partner')::boolean));
select test.ok('the supplier''s email is queued once', app.greeting_queue((select (x ->> 'run_id')::uuid from g limit 1), 'print@example.test', 'Hi', 'x', 'x', 'https://example.test/u', pg_temp.at('2035-12-24 10:31'))
  and not app.greeting_queue((select (x ->> 'run_id')::uuid from g limit 1), 'print@example.test', 'Hi', 'x', 'x', 'https://example.test/u', pg_temp.at('2035-12-24 10:31')));
insert into app.fx_stop (email, phone) values ('print@example.test', '+14165550177') on conflict do nothing;
select app.text_stops_set('["+14165550177"]');
select test.eq('a supplier who texted STOP gets nothing', app.greeting_partner_may('print@example.test'), false);
select app.text_stops_set('[]');
