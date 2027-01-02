-- 50: the shared line (0061, REQ-011, REQ-018): the line is set up by the migration, whose account the Quo key is, the number a
-- business may show, and one proof of routing for calls and texts alike: one business, several, none.
select test.suite('50 shared line');
select test.mk_business('sla');
select test.mk_business('slb');
select test.mk_business('tokenrocket') where not exists (select 1 from hub.business where slug = 'tokenrocket');
do $$ begin if not exists (select 1 from hub.staff where is_owner and status = 'active') then perform test.mk_staff('sl_owner', true); end if; end $$;
create temp table sl as select (select id from hub.staff where is_owner and status = 'active' limit 1) as own, (select e164 from hub.comms_line where id = 'main') as line;
grant select on sl to hub_app;
select test.mk_staff('sl_cs');
select test.grant(test.id('staff:sl_cs'), 'sla', 'support');
select test.grant(test.id('staff:sl_cs'), 'slb', 'support');
select test.eq('there is one line called main', (select count(*) from hub.comms_line where id = 'main'), 1::bigint);

create function pg_temp.open() returns text language sql security definer as $$ select string_agg(title || ':' || severity || ':' || role, ',') from hub.alert where ext_id = 'hub:quo-webhook' and cleared_at is null $$;
update hub.alert set cleared_at = now() where ext_id = 'hub:quo-webhook' and cleared_at is null;
update hub.comms_quo_state set line_state = null where id;

-- whose account the key is
set role hub_app;
select app.quo_line_checked('no_key');
select test.eq('no key: no alert', pg_temp.open(), null);
select test.eq('no key: a business is given no number', app.comms_line_number('sla'), null);
select app.quo_line_checked('other_account');
select app.quo_line_checked('other_account');
select test.eq('a key of another account: one urgent alert, for the owner', pg_temp.open(), 'The phone key belongs to another Quo account:urgent:hub_owner');
select test.eq('and still no number', app.comms_line_number('sla'), null);
select test.eq('the owner''s page says it', app.quo_status((select own from sl)) ->> 'line_state', 'other_account');
select app.quo_line_checked('held');
select test.eq('the right key clears it', pg_temp.open(), null);
select test.eq('now a business is given the number', app.comms_line_number('sla'), (select line from sl));
select test.eq('TokenRocket never is', app.comms_line_number('tokenrocket'), null);
select app.quo_webhook_checked('off', 'Key refused.');
select app.quo_line_checked('held');
select test.ok('a phone link that is off stays an alert while the account is right', pg_temp.open() like 'Calls and texts do not reach the hub:urgent:%');
select app.quo_webhook_checked('on', null);
select app.quo_line_checked('key_refused');
select test.ok('a key Quo does not take is an alert', pg_temp.open() like 'Quo does not take the phone key:urgent:%');
select app.quo_line_checked('no_key');
select test.eq('taking the key out clears it', pg_temp.open(), null);
select test.throws('no other state', $$select app.quo_line_checked('maybe')$$, 'Not a state');

-- the key the owner pastes: sealed, never shown, the owner only
select test.throws('only the owner saves a key', format($$select app.quo_api_key_save(%L, '\x0102030405'::bytea)$$, test.id('staff:sl_cs')), 'owner');
select test.eq('nothing is kept of a refused save', app.quo_api_key(), null);
select app.quo_api_key_save((select own from sl), '\x0102030405'::bytea);
select test.eq('the server reads what was sealed', app.quo_api_key(), 'AQIDBAU=');
select test.ok('the owner sees that there is one, never the key', app.quo_status((select own from sl)) ->> 'key_at' is not null and app.quo_status((select own from sl))::text !~ 'AQIDBAU|0102030405');
select app.quo_api_key_save((select own from sl), null);
select test.ok('removed', app.quo_api_key() is null and app.quo_status((select own from sl)) ->> 'key_at' is null);
reset role;
select test.eq('the audit says it changed and was removed', (select string_agg(action || ' ' || detail, ',' order by id) from hub.audit_log where target_kind = 'quo_key'), 'quo_key_changed {},quo_key_removed {}');
select test.ok('the key is in no audit line', not exists (select 1 from hub.audit_log where detail::text ~ 'AQIDBAU|0102030405'));

-- routing: a known customer's call and text both land under the right business, several under each, none under nobody
select app.sync_customers('sla', '[{"id":"a-1","name":"Ona Single","phone":"+15550150001"},{"id":"a-2","name":"Tia Double","phone":"+15550150002"}]', 'c');
select app.sync_customers('slb', '[{"id":"b-2","name":"Tia Double","phone":"+15550150002"}]', 'c');
create function pg_temp.desk(p_business text, p_channel text) returns text language sql as $$
  select string_agg(x ->> 'number', ',' order by x ->> 'number') from jsonb_array_elements(app.comms_inbox(test.id('staff:sl_cs'), p_business, p_channel)) x where x ->> 'number' like '+1555015000%' $$;
set role hub_app;
select app.comms_record((select line from sl), jsonb_build_object('ext_id', 'sl-' || c || n, 'channel', c, 'direction', 'in', 'number', '+1555015000' || n, 'status', case c when 'call' then 'ringing' else 'received' end))
  from unnest(array['call', 'text']) c, generate_series(1, 3) n;
select test.eq(c || ': known to one business, or to both: under the first', pg_temp.desk('sla', c), '+15550150001,+15550150002') from unnest(array['call', 'text']) c;
select test.eq(c || ': under the second only who it knows', pg_temp.desk('slb', c), '+15550150002') from unnest(array['call', 'text']) c;
select test.eq(c || ': known to none: unassigned', pg_temp.desk('none', c), '+15550150003') from unnest(array['call', 'text']) c;
reset role;
select test.eq('each is filed with that business''s own customer', (select string_agg(t.e164 || ' ' || m.business || ':' || m.customer_id, ', ' order by t.e164, m.business)
  from hub.phone_thread_match m join hub.phone_thread t on t.id = m.thread_id where t.e164 like '+1555015000%'), '+15550150001 sla:a-1, +15550150002 sla:a-2, +15550150002 slb:b-2');

-- a text that went is answered again while the line is closed; one that did not go, or another business's, is not
select app.comms_text_done((app.comms_text_request('sla', 'key-sl-sent1', jsonb_build_object('from', line, 'to', '+15550150001', 'kind', 'transactional', 'signed_by', 'Maya', 'text_length', 40, 'about', '{"kind":"job","id":"j1"}'::jsonb)) ->> 'id')::uuid, 'ext-sl-1', null) from sl;
select app.comms_text_request('sla', 'key-sl-open1', jsonb_build_object('from', line, 'to', '+15550150001', 'kind', 'transactional', 'signed_by', 'Maya', 'text_length', 40, 'about', '{"kind":"job","id":"j1"}'::jsonb)) from sl;
select test.eq('only a text that went out is answered again', (app.comms_text_sent('sla', 'key-sl-sent1') is not null) || '/' || (app.comms_text_sent('slb', 'key-sl-sent1') is not null) || '/' || (app.comms_text_sent('sla', 'key-sl-open1') is not null), 'true/false/false');
