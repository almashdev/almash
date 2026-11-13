-- 08: one shared phone number for every brand (0007): the brand of each call and text is guessed (menu digit, only
-- customer, last contact) or set by staff, every list and the pop-up split by brand, and nobody sees a brand they do
-- not work.
select test.suite('08 shared line by brand');

select test.mk_business('cleanx');
select test.mk_business('zillx');
select test.mk_business('ejarx');
select test.mk_staff('line_owner_lou', true);
select test.mk_staff('cs_cara');
select test.mk_staff('zil_only_zed');
select test.grant(test.id('staff:cs_cara'), 'cleanx', 'support');
select test.grant(test.id('staff:cs_cara'), 'zillx', 'support');
select test.grant(test.id('staff:zil_only_zed'), 'zillx', 'support');
select app.comms_line_save(test.id('staff:line_owner_lou'), 'main', '+16475550000', 'Almash main line',
  '[{"business":"cleanx","menu_digit":1},{"business":"zillx","menu_digit":2},{"business":"ejarx","menu_digit":3}]');
select app.brand_script_save(test.id('staff:line_owner_lou'), 'cleanx', 'Thanks for calling the exterior care team, this is {name}.', '["Ask for the property address", "Offer the spring gutter clean"]');
select test.throws('support staff cannot change a brand script',
  format('select app.brand_script_save(%L, ''zillx'', ''Hi'', ''[]'')', test.id('staff:cs_cara')), 'Only the owner or an admin');
-- a caller who is a customer of one brand only
select app.sync_customers('zillx', '[{"id":"z9","name":"Robin Caller","phone":"+14165559999","phone_verified":true}]', 'c');

set role hub_app;
select test.eq('a caller who pressed 1 is the first brand', app.comms_record('+16475550000', '{"ext_id":"c1","channel":"call","direction":"in","other_e164":"+14165551111","status":"ringing","menu_digit":1}') ->> 'brand', 'cleanx');
select test.eq('a caller known to one brand only is that brand', app.comms_record('+16475550000', '{"ext_id":"c2","channel":"call","direction":"in","other_e164":"+14165559999","status":"ringing"}') ->> 'brand', 'zillx');
select test.eq('an unknown caller with no menu choice has no brand yet', app.comms_record('+16475550000', '{"ext_id":"c3","channel":"call","direction":"in","other_e164":"+14165553333","status":"ringing"}') ->> 'brand', null);
select test.eq('a repeat event is the same row', app.comms_record('+16475550000', '{"ext_id":"c3","channel":"call","direction":"in","other_e164":"+14165553333","status":"ringing","menu_digit":2}') ->> 'new', 'false');
reset role;
select test.eq('a menu digit pressed later sets the brand', (select brand || ':' || brand_source from hub.comms_event where ext_id = 'c3'), 'zillx:menu');
select test.eq('the caller is linked to the directory person', (select person_id is not null from hub.comms_event where ext_id = 'c2'), true);
select app.comms_record('+16475550000', '{"ext_id":"t1","channel":"text","direction":"in","other_e164":"+14165551111","status":"received","text_length":42}');
select test.eq('a text from someone who last called about a brand is that brand (last contact)', (select brand || ':' || brand_source from hub.comms_event where ext_id = 't1'), 'cleanx:last_contact');
select test.eq('no message body is stored, only its length', (select count(*) from information_schema.columns where table_schema = 'hub' and table_name = 'comms_event' and column_name ~ 'body|message|transcript'), 0::bigint);
select app.comms_record('+16475550000', '{"ext_id":"c4","channel":"call","direction":"in","other_e164":"+14165554444","status":"ringing","menu_digit":3}');

set role hub_app;
select test.eq('ringing calls for someone working two brands: theirs only (not the third brand)',
  (select string_agg(x ->> 'other_e164', ',' order by x ->> 'other_e164') from jsonb_array_elements(app.comms_ringing(test.id('staff:cs_cara'))) x), '+14165551111,+14165553333,+14165559999');
select test.eq('ringing calls for one brand''s staff', (select string_agg(x ->> 'other_e164', ',' order by x ->> 'other_e164') from jsonb_array_elements(app.comms_ringing(test.id('staff:zil_only_zed'))) x), '+14165553333,+14165559999');
reset role;
do $$
declare v uuid := (select id from hub.comms_event where ext_id = 'c2'); p jsonb;
begin
  p := app.call_popup(test.id('staff:cs_cara'), v);
  perform test.eq('pop-up: the caller''s name from the directory', p -> 'person' ->> 'name', 'Robin Caller');
  perform test.eq('pop-up: the brand guess and why', (p -> 'event' ->> 'brand') || ':' || (p -> 'event' ->> 'brand_source'), 'zillx:only_customer');
  perform test.eq('pop-up: the brands this person can pick, in menu order', (select string_agg(b ->> 'business', ',') from jsonb_array_elements(p -> 'brands') b), 'cleanx,zillx');
  perform test.eq('pop-up: each brand''s script', (select b ->> 'greeting' from jsonb_array_elements(p -> 'brands') b where b ->> 'business' = 'cleanx'), 'Thanks for calling the exterior care team, this is {name}.');
  perform test.eq('the owner sees all three brands', jsonb_array_length(app.call_popup(test.id('staff:line_owner_lou'), v) -> 'brands'), 3);
  perform app.comms_note_add(test.id('staff:cs_cara'), v, null, 'zillx', 'Wants 50 hoodies by Friday');
  perform test.throws('a note for a brand the person does not work is refused',
    format('select app.comms_note_add(%L, %L, null, ''ejarx'', ''x'')', test.id('staff:cs_cara'), v), 'do not work');
  perform test.eq('the note is on the pop-up of the next call from that number', (select app.call_popup(test.id('staff:cs_cara'), v) -> 'notes' -> 0 ->> 'text'), 'Wants 50 hoodies by Friday');
  perform test.eq('the call is handled once noted', (select handled_by from hub.comms_event where id = v), test.id('staff:cs_cara'));
end $$;
do $$
declare v uuid := (select id from hub.comms_event where ext_id = 'c4');
begin
  perform test.eq('a call of a brand the person does not work has no pop-up', app.call_popup(test.id('staff:cs_cara'), (select id from hub.comms_event where ext_id = 'c4' and brand = 'ejarx')), null);
  perform test.throws('staff cannot move a call to a brand they do not work', format('select app.comms_set_brand(%L, %L, ''ejarx'')', test.id('staff:cs_cara'), (select id from hub.comms_event where ext_id = 'c1')), 'do not work');
  perform app.comms_set_brand(test.id('staff:cs_cara'), (select id from hub.comms_event where ext_id = 'c1'), 'zillx');
  perform test.eq('staff change the brand', (select brand || ':' || brand_source from hub.comms_event where ext_id = 'c1'), 'zillx:staff');
end $$;

-- the inbox, split by brand
select test.eq('inbox for one brand', (select string_agg(x ->> 'other_e164', ',' order by x ->> 'other_e164') from jsonb_array_elements(app.comms_inbox(test.id('staff:cs_cara'), 'cleanx')) x), '+14165551111');
select test.eq('inbox for all brands the person works leaves out the others', jsonb_array_length(app.comms_inbox(test.id('staff:cs_cara'))), 4);
select test.eq('inbox texts only', (select string_agg(x ->> 'channel', ',') from jsonb_array_elements(app.comms_inbox(test.id('staff:cs_cara'), null, 'text')) x), 'text');
select test.eq('the unhandled count per brand', app.comms_counts(test.id('staff:cs_cara')) ->> 'cleanx', '1');
select test.eq('staff without a brand on the line see nothing', jsonb_array_length(app.comms_inbox(test.id('staff:secret_keeper'))), 0);
