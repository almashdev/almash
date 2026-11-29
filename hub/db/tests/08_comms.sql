-- 08: the one shared phone number (inventory 10b, 0007): one thread per number, calls ring everyone, matches come from the
-- businesses' own records, the business is a tag on notes only (untagged allowed), STOP opts the number out everywhere.
select test.suite('08 shared line');

select test.mk_business('cleanx');
select test.mk_business('zillx');
select test.mk_business('ajarx');
select test.mk_staff('line_owner_lou', true);
select test.mk_staff('cs_cara');
select test.mk_staff('zil_only_zed');
select test.grant(test.id('staff:cs_cara'), 'cleanx', 'support');
select test.grant(test.id('staff:cs_cara'), 'zillx', 'support');
select test.grant(test.id('staff:zil_only_zed'), 'zillx', 'support');
select app.comms_line_save(test.id('staff:line_owner_lou'), 'main', '+16475550000', 'Almash main line');
select app.business_script_save(test.id('staff:line_owner_lou'), 'cleanx', '{"situations":[{"code":"quote","title":"Quote","steps":["Ask for the address"]}],"faq":[]}');
select test.throws('support staff cannot change a business''s scripts',
  format('select app.business_script_save(%L, ''zillx'', ''{"situations":[],"faq":[]}'')', test.id('staff:cs_cara')), 'Only the owner or an admin');
select app.sync_customers('zillx', '[{"id":"z9","name":"Robin Caller","phone":"+14165559999","phone_verified":true}]', 'c');

set role hub_app;
select app.comms_record('+16475550000', '{"ext_id":"c1","channel":"call","direction":"in","number":"+14165551111","status":"ringing"}');
select app.comms_record('+16475550000', '{"ext_id":"c2","channel":"call","direction":"in","number":"+14165559999","status":"ringing"}');
select app.comms_record('+16475550000', '{"ext_id":"t1","channel":"text","direction":"in","number":"+14165551111","status":"received","text_length":42}');
select test.eq('a repeat event is the same row', app.comms_record('+16475550000', '{"ext_id":"c1","channel":"call","direction":"in","number":"+14165551111","status":"answered"}') ->> 'new', 'false');
reset role;
select test.eq('one thread per number: a call and a text from the same number share it',
  (select count(distinct thread_id) from hub.comms_event where ext_id in ('c1','t1')), 1::bigint);
select test.eq('no business, menu or brand column on calls or threads',
  (select count(*) from information_schema.columns where table_schema = 'hub' and table_name in ('comms_event','phone_thread') and column_name ~ 'brand|business|menu'), 0::bigint);
-- 0018 (owner brief 2026-11-25): the hub keeps what a text says and a call's transcript, so they show in the hub (20_quo_full.sql)
select test.eq('a text''s body and a call''s transcript are kept (0018)',
  (select count(*) from information_schema.columns where table_schema = 'hub' and table_name = 'comms_event' and column_name in ('body','transcript')), 2::bigint);
select test.eq('the directory names the caller', (select p.display_name from hub.phone_thread t join hub.person p on p.id = t.person_id where t.e164 = '+14165559999'), 'Robin Caller');
select app.comms_record('+16475550000', '{"ext_id":"t2","channel":"text","direction":"in","number":"+14165551111","status":"received","text_length":4,"keyword":"stop"}');
select test.ok('STOP opts the number out of marketing (every business)', (select marketing_opt_out_at is not null from hub.phone_thread where e164 = '+14165551111'));

set role hub_app;
select test.eq('calls ring everyone who works the line, whatever their business',
  (select string_agg(x ->> 'number', ',' order by x ->> 'number') from jsonb_array_elements(app.comms_ringing(test.id('staff:zil_only_zed'))) x), '+14165559999');
select test.eq('the answered call no longer rings', (select count(*) from jsonb_array_elements(app.comms_ringing(test.id('staff:cs_cara'))) x where x ->> 'number' = '+14165551111'), 0::bigint);
select test.eq('staff with no role anywhere hear nothing', jsonb_array_length(app.comms_ringing(test.id('staff:secret_keeper'))), 0);
reset role;

do $$
declare v uuid := (select id from hub.comms_event where ext_id = 'c2'); th uuid := (select thread_id from hub.comms_event where ext_id = 'c2'); p jsonb; n bigint;
begin
  -- the live lookup found the number in two businesses; ajarx did not answer
  perform app.comms_match_save(test.id('staff:cs_cara'), th, array['cleanx','zillx'], '[{"business":"zillx","customer_id":"z9"},{"business":"cleanx","customer_id":"k4"}]');
  p := app.call_popup(test.id('staff:zil_only_zed'), v);
  perform test.eq('pop-up: the caller''s name and number', (p -> 'thread' ->> 'name') || ' ' || (p -> 'thread' ->> 'number'), 'Robin Caller +14165559999');
  perform test.eq('pop-up: matches only in the businesses the person works', (select string_agg(m ->> 'business', ',') from jsonb_array_elements(p -> 'matches') m), 'zillx');
  perform test.eq('the owner sees both matches', jsonb_array_length(app.call_popup(test.id('staff:line_owner_lou'), v) -> 'matches'), 2);
  perform app.comms_match_save(test.id('staff:cs_cara'), th, array['cleanx'], '[]');
  perform test.eq('a business that answered without the number drops its match; one that did not answer keeps it',
    (select string_agg(business, ',' order by business) from hub.phone_thread_match where thread_id = th), 'zillx');
  n := app.comms_note_add(test.id('staff:cs_cara'), th, v, null, 'Asked about prices, did not say which service');
  perform test.eq('a note can be untagged', (select business from hub.comms_note where id = n), null);
  perform app.comms_note_tag(test.id('staff:cs_cara'), n, 'cleanx');
  perform test.eq('one tap tags it', (select business from hub.comms_note where id = n), 'cleanx');
  perform test.throws('a tag the person does not work is refused', format('select app.comms_note_tag(%L, %L, ''ajarx'')', test.id('staff:cs_cara'), n), 'do not work');
  perform test.eq('a note tagged with a business Zed does not work is hidden from him', jsonb_array_length(app.call_popup(test.id('staff:zil_only_zed'), v) -> 'notes'), 0);
  perform app.comms_note_add(test.id('staff:zil_only_zed'), th, null, 'zillx', 'Wants 50 hoodies by Friday');
  perform test.eq('notes across the businesses, newest first', (select string_agg(x ->> 'text', ' | ') from jsonb_array_elements(app.call_popup(test.id('staff:cs_cara'), v) -> 'notes') x),
    'Wants 50 hoodies by Friday | Asked about prices, did not say which service');
  perform test.eq('the call is handled once noted', (select handled_by from hub.comms_event where id = v), test.id('staff:cs_cara'));
  perform test.eq('the scripts a person reads are those of the businesses they work', (select string_agg(k, ',') from jsonb_object_keys(app.comms_scripts(test.id('staff:cs_cara'))) k), 'cleanx');
end $$;

-- the Phone page: one list, filtered by business
select test.eq('one list of threads, one per number', jsonb_array_length(app.comms_inbox(test.id('staff:cs_cara'))), 2);
select test.eq('filter by business: threads known to it or with a note tagged with it',
  (select string_agg(x ->> 'number', ',') from jsonb_array_elements(app.comms_inbox(test.id('staff:cs_cara'), 'cleanx')) x), '+14165559999');
select test.eq('filter "not tagged": threads no business knows', (select string_agg(x ->> 'number', ',') from jsonb_array_elements(app.comms_inbox(test.id('staff:cs_cara'), 'none')) x), '+14165551111');
select test.eq('texts only', (select string_agg(x -> 'last' ->> 'channel', ',') from jsonb_array_elements(app.comms_inbox(test.id('staff:cs_cara'), null, 'text')) x), 'text');
select test.eq('the waiting count', (app.comms_counts(test.id('staff:cs_cara')) ->> 'all')::int, 1);
select test.eq('a thread''s calls and texts', jsonb_array_length(app.comms_thread(test.id('staff:cs_cara'), (select thread_id from hub.comms_event where ext_id = 't1')) -> 'events'), 3);
select test.eq('staff with no role anywhere see no threads', jsonb_array_length(app.comms_inbox(test.id('staff:secret_keeper'))), 0);
