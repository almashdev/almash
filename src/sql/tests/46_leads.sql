-- kit leads: a form typed and not sent becomes one lead, the phone box makes one at once, claims end, outcomes set the next step.
select test.suite('kit leads');
create function app.dash_wins(p_from timestamptz) returns table (at timestamptz, lead_id text, email text, phone text, booked boolean, revenue_cents bigint, discount_cents bigint) language sql stable as $$ select null::timestamptz, null::text, null::text, null::text, false, 0::bigint, 0::bigint where false $$;
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-000000460001', 'lsam@example.test', 'Lsam', 'sales'), ('00000000-0000-4000-8000-000000460002', 'lkim@example.test', 'Lkim', 'sales') on conflict do nothing;
create function pg_temp.typed(p_browser integer, p_more jsonb) returns boolean language sql as $$ select (app.lead_typed(jsonb_build_object('browser', '00000000-0000-4000-8000-00000046' || lpad(p_browser::text, 4, '0'), 'form', 'request', 'visitor', 'v46-' || p_browser) || p_more) ->> 'ok')::boolean $$;
create function pg_temp.refused(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'it worked'; exception when others then return sqlerrm; end $$;
update app.lead set owner_id = '00000000-0000-4000-8000-000000460002' where owner_id is null; -- leads of the suites before: not free here

select test.eq('no way to reach them: nothing is kept', pg_temp.typed(9, '{"name": "Nobody"}'), false);
select pg_temp.typed(1, '{"email": "typo@example.test"}'); select pg_temp.typed(1, '{"email": "ann46@example.test", "name": "Ann", "about": "/item/a"}');
select test.eq('one row for the form and the browser, corrected', (select string_agg(email || name, ',') from app.lead_capture where visitor = 'v46-1'), 'ann46@example.testAnn');
select app.lead_follow();
select test.eq('still typing: no lead yet', (select count(*) from app.lead where email = 'ann46@example.test'), 0::bigint);
create temp table l46 as select app.lead_follow(now() + interval '11 minutes') as r;
select test.eq('left alone: one new lead, told once', (select jsonb_array_length(r -> 'new') from l46) || '|' || (select count(*) from app.lead where email = 'ann46@example.test' and source = 'unfinished_form' and path = '/item/a'), '1|1');
select id as ann from app.lead where email = 'ann46@example.test' \gset
select test.eq('and the job again changes nothing', jsonb_array_length(app.lead_follow(now() + interval '12 minutes') -> 'new'), 0);
create temp table m46 as select app.lead_follow(now() + interval '61 minutes') as r;
select test.eq('one email to finish it, and a To do because nobody made contact', (select r -> 'finish' #>> '{0,to}' from m46) || '|' || (select r ->> 'todos' from m46) || '|' || (select title from app.todo where source = 'lead:' || :'ann' and done_at is null), 'ann46@example.test|1|Contact a new lead: Ann');
select pg_temp.typed(2, '{"email": "ann46@example.test"}'); select pg_temp.typed(3, '{"email": "quiet46@example.test"}'); select pg_temp.typed(4, '{"email": "shop46@example.test", "finish": false}');
insert into app.email_suppression (address, reason) values ('gone46@example.test', 'unsubscribe') on conflict do nothing; select pg_temp.typed(5, '{"email": "gone46@example.test"}');
select app.lead_follow(now() + interval '11 minutes');
select test.eq('never twice, never to a person who said no or unsubscribed, never about a form of a shop', jsonb_array_length(app.lead_follow(now() + interval '70 minutes') -> 'finish'), 0);
select test.eq('the same person is one lead', (select count(*) from app.lead where email = 'ann46@example.test'), 1::bigint);
select app.lead_form_done('{"browser": "00000000-0000-4000-8000-000000460001", "form": "request"}');
select test.eq('sent after all: said on the lead, its To do closed', (select count(*) from app.kit_lead_said where lead_id = :'ann' and text like 'They sent%') || '|' || (select count(*) from app.todo where source = 'lead:' || :'ann' and done_at is null), '1|0');
select pg_temp.typed(6, '{"email": "other46@example.test"}'); insert into app.lead (email, source) values ('other46@example.test', 'website');
select app.lead_follow(now() + interval '11 minutes');
select test.eq('reached us another way meanwhile: no second lead', (select string_agg(source, ',') from app.lead where email = 'other46@example.test'), 'website');

create temp table p46 as select app.lead_phone('{"browser": "00000000-0000-4000-8000-000000460007", "kind": "photos", "phone": "+15550104607", "about": "/item/b", "visitor": "v46"}') as r;
select test.eq('a number given is a lead at once', (select (r ->> 'new') from p46), 'true');
select test.eq('and again is the same one', app.lead_phone('{"browser": "00000000-0000-4000-8000-000000460007", "kind": "photos", "phone": "+15550104607"}') ->> 'id', (select r ->> 'id' from p46));
select pg_temp.typed(7, '{"form": "book"}');
select test.eq('a form with no contact fields takes the number this browser gave', exists (select 1 from app.lead_capture where form = 'book' and phone = '+15550104607'), true);
select app.lead_box_count('{"kind": "photos", "e": "shown"}');
select test.eq('the box is counted, with no person in it', (select shown || '|' || given from app.lead_box_day where kind = 'photos'), '1|2');

update app.lead set owner_id = '00000000-0000-4000-8000-000000460002' where owner_id is null and id <> :'ann';
select test.eq('next lead: the free one', app.lead_take('00000000-0000-4000-8000-000000460001', '{}') ->> 'id', :'ann');
select test.eq('nobody else can take it', pg_temp.refused(format('select app.lead_take(%L, %L)', '00000000-0000-4000-8000-000000460002', jsonb_build_object('id', :'ann'))), 'Somebody took this lead just before you.');
select test.eq('nothing left', pg_temp.refused($$select app.lead_take('00000000-0000-4000-8000-000000460002', '{}')$$), 'No lead is waiting. Well done.');
select app.lead_follow(now() + interval '16 minutes');
select test.eq('a claim without contact ends', (select owner_id is null from app.lead where id = :'ann'), true);
select app.lead_take('00000000-0000-4000-8000-000000460001', jsonb_build_object('id', :'ann'));
select test.eq('a lost lead needs its reason', pg_temp.refused(format('select app.lead_outcome(%L, %L)', '00000000-0000-4000-8000-000000460001', jsonb_build_object('id', :'ann', 'how', 'call', 'result', 'lost'))), 'Say why this lead is lost.');
select app.lead_outcome('00000000-0000-4000-8000-000000460001', jsonb_build_object('id', :'ann', 'how', 'call', 'result', 'no_answer', 'again', '60', 'note', 'Voicemail full'));
select test.eq('an outcome keeps the lead, says it and sets the next time', (select status || '|' || (claim_until is null) || '|' || (follow_up_at between now() + interval '59 minutes' and now() + interval '61 minutes') from app.lead where id = :'ann') || '|' || (select text from app.kit_lead_said where lead_id = :'ann' order by at desc limit 1), E'contacted|true|true|Called: no answer.\nVoicemail full');
select app.lead_follow(now() + interval '2 hours');
select test.eq('due again: a To do, and the claim stays', (select title from app.todo where source = 'lead:' || :'ann' and done_at is null) || '|' || (select owner_id is not null from app.lead where id = :'ann'), 'Contact this lead again: Ann|true');
create or replace function app.dash_wins(p_from timestamptz) returns table (at timestamptz, lead_id text, email text, phone text, booked boolean, revenue_cents bigint, discount_cents bigint) language sql stable as $$ select now() + interval '1 minute', null::text, 'Ann46@example.test', null::text, true, 100::bigint, 0::bigint $$;
select app.lead_follow();
select test.eq('they booked: won, and the To do is closed', (select status from app.lead where id = :'ann') || (select count(*) from app.todo where source = 'lead:' || :'ann' and done_at is null), 'won0');
-- two people at one browser, a lead that is over, forgetting, the hourly limit, quiet people in front
select pg_temp.typed(10, '{"email": "alice46@example.test", "name": "Alice", "phone": "+15550104610"}'); select app.lead_follow(now() + interval '11 minutes');
select pg_temp.typed(10, '{"email": "bob46@example.test"}');
select test.eq('another email is another person: a row of its own, with nothing of the first one', (select concat_ws('|', name, email, phone, lead_id) from app.lead_capture where browser = '00000000-0000-4000-8000-000000460010' and sent_at is null), 'bob46@example.test');
select test.eq('and the first lead is untouched', (select concat_ws('|', name, email, phone) from app.lead where email = 'alice46@example.test'), 'Alice|alice46@example.test|+15550104610');
select app.lead_follow(now() + interval '11 minutes');
update app.lead set status = 'spam' where email = 'bob46@example.test'; select pg_temp.typed(10, '{"email": "bob46@example.test", "name": "Bob"}');
select test.eq('a lead that is over is not used again', (select concat_ws('|', name, email, lead_id) from app.lead_capture where browser = '00000000-0000-4000-8000-000000460010' and sent_at is null), 'Bob|bob46@example.test');
select app.lead_forget('{"browser": "00000000-0000-4000-8000-000000460010"}');
select test.eq('the visitor chose the least: what was typed is gone', (select count(*) from app.lead_capture where browser = '00000000-0000-4000-8000-000000460010'), 0::bigint);
insert into app.lead_capture (browser, form, email, typed_at) select gen_random_uuid(), 'request', 'quiet46n' || n || '@example.test', now() - interval '20 minutes' from generate_series(1, 60) n;
insert into app.lead_capture (browser, form, email, typed_at) select gen_random_uuid(), 'request', 'many46n' || n || '@example.test', now() - interval '10 minutes' from generate_series(1, 130) n;
create temp table f46 as select app.lead_follow(now() + interval '61 minutes') as r;
select test.eq('quiet people never hold back the others, and no name goes out', (select jsonb_array_length(r -> 'finish') || '|' || (r::text like '%"name"%') from f46), '50|false');
select app.lead_follow(now() + interval '61 minutes'); select app.lead_follow(now() + interval '61 minutes');
select test.ok('at most 100 emails an hour', (select count(*) from app.lead_capture where asked_at is not null) between 90 and 101);
select app.lead_follow(now() + interval '181 days');
select test.eq('a lead made of an unsent form that nobody contacted goes too; one that was won stays', (select count(*) from app.lead where source = 'unfinished_form' and last_contact_at is null) || '|' || (select status from app.lead where id = :'ann'), '0|won');
select test.eq('what was typed is deleted in time', (select count(*) from app.lead_capture), 0::bigint);
-- the faults a review found (0.68.1)
create function pg_temp.lead46(p text) returns uuid language sql as $$ select id from app.lead where email = p or phone = p order by created_at desc limit 1 $$;
select test.eq('an address no mail server can use is not kept', pg_temp.typed(20, '{"email": "josé46@example.test"}'), false);
select pg_temp.typed(21, '{"email": "bad46@example.test"}'); select pg_temp.typed(22, '{"email": "good46@example.test"}');
create function app.lead46_no() returns trigger language plpgsql as $$ begin if new.email = 'bad46@example.test' then raise exception 'no'; end if; return new; end $$;
create trigger lead46_no before insert on app.lead for each row execute function app.lead46_no();
select app.lead_follow(now() + interval '11 minutes');
drop trigger lead46_no on app.lead; drop function app.lead46_no();
select test.eq('one row that is refused never stops the others', (select count(*) from app.lead where email in ('bad46@example.test', 'good46@example.test')), 1::bigint);
insert into app.lead (email, source, created_at) values ('late46@example.test', 'website', now() - interval '1 minute'); select pg_temp.typed(23, '{"email": "late46@example.test"}');
select app.lead_follow(now() + interval '11 minutes');
select test.eq('a save that comes after the form was sent is no second lead', (select count(*) from app.lead where email = 'late46@example.test'), 1::bigint);
select pg_temp.typed(24, '{"email": "amy46@example.test", "phone": "+15550104624", "name": "Amy"}'); select app.lead_follow(now() + interval '11 minutes');
select pg_temp.typed(25, '{"phone": "+15550104624", "name": "Bob"}'); select app.lead_follow(now() + interval '11 minutes'); select pg_temp.typed(25, '{"email": "bob46@example.test", "phone": "+15550104624", "name": "Bob"}');
select test.eq('another device with the same number never overwrites the person', (select name || email from app.lead where phone = '+15550104624'), 'Amyamy46@example.test');
select test.eq('what it typed is a note', (select count(*) from app.kit_lead_said where lead_id = pg_temp.lead46('+15550104624') and text like 'Typed in a form since, and not checked: Bob, bob46@example.test%'), 1::bigint);
select pg_temp.typed(26, '{"email": "least46@example.test"}'); select app.lead_follow(now() + interval '11 minutes'); select app.lead_forget('{"browser": "00000000-0000-4000-8000-000000460026"}');
select test.eq('chose the least after it became a lead: the lead is gone too', (select count(*) from app.lead where email = 'least46@example.test'), 0::bigint);
select app.lead_forget('{"browser": "00000000-0000-4000-8000-000000460025"}');
select test.eq('but never the lead of another device', (select count(*) from app.lead where phone = '+15550104624'), 1::bigint);
update app.lead set owner_id = '00000000-0000-4000-8000-000000460002' where owner_id is null and phone is distinct from '+15550104624';
select app.lead_take('00000000-0000-4000-8000-000000460001', '{}'); select app.lead_follow(now() + interval '16 minutes');
select test.eq('a claim that ends asks the team at once', (select count(*) from app.todo where source = 'lead:' || pg_temp.lead46('+15550104624') and done_at is null), 1::bigint);
-- the faults a review found (0.88.1): a stranger who types somebody's address reaches nothing of theirs
select pg_temp.typed(30, '{"email": "own46@example.test", "name": "Own"}'); select app.lead_follow(now() + interval '11 minutes'); select pg_temp.typed(30, '{"email": "own46@example.test", "name": "Owen", "phone": "+15550104630"}');
select test.eq('the browser that made the lead adds to it', (select name || phone from app.lead where email = 'own46@example.test'), 'Owen+15550104630');
insert into app.lead (email, name, source, status) values ('real46@example.test', 'Real', 'website', 'new'); update app.lead set created_at = now() - interval '2 days', source = 'unfinished_form' where email = 'real46@example.test';
select pg_temp.typed(31, '{"email": "real46@example.test", "name": "Fake"}'); select app.lead_follow(now() + interval '11 minutes');
select test.eq('its row only joined the lead', (select (lead_id = pg_temp.lead46('real46@example.test')) || '|' || made from app.lead_capture where browser = '00000000-0000-4000-8000-000000460031'), 'true|false');
select pg_temp.typed(31, '{"email": "real46@example.test", "name": "Fake", "phone": "+15550104631"}'); select app.lead_form_done('{"browser": "00000000-0000-4000-8000-000000460031", "form": "request"}');
select pg_temp.typed(31, '{"email": "real46@example.test"}'); select app.lead_follow(now() + interval '11 minutes'); select app.lead_forget('{"browser": "00000000-0000-4000-8000-000000460031"}');
select test.eq('and never changes, closes or deletes it', (select name || coalesce(phone, '') || status from app.lead where email = 'real46@example.test'), 'Realnew');
select pg_temp.typed(32, jsonb_build_object('email', 'flood46n' || n || '@example.test', 'form', 'f' || n)) from generate_series(1, 12) n;
select test.eq('ten new rows a day from one address', (select count(*) from app.lead_capture where visitor = 'v46-32'), 10::bigint);
select app.lead_follow(now() + interval '11 minutes'); select app.lead_erase('FLOOD46n1@example.test', ''); select app.lead_erase(null, '(555) 010-4630');
select test.eq('an erased person is gone, by address or by number, and nobody else', (select count(*) from app.lead where email in ('flood46n1@example.test', 'own46@example.test')) + (select count(*) from app.lead_capture where email in ('flood46n1@example.test', 'own46@example.test')) || '|' || (select count(*) from app.lead where email like 'flood46n%'), '0|9');
-- a form that was sent stays, with its lead, when the visitor chooses the least afterwards; and typing and forgetting is no way around the limit
select pg_temp.typed(33, '{"email": "sent46@example.test"}'); select app.lead_follow(now() + interval '11 minutes');
update app.lead_capture set sent_at = now() where browser = '00000000-0000-4000-8000-000000460033'; select app.lead_forget('{"browser": "00000000-0000-4000-8000-000000460033"}');
select test.eq('a sent form is not forgotten', (select count(*) from app.lead_capture where browser = '00000000-0000-4000-8000-000000460033') || '|' || (select count(*) from app.lead where email = 'sent46@example.test'), '1|1');
select app.lead_forget('{"browser": "00000000-0000-4000-8000-000000460032"}');
select test.eq('forgotten rows count too: no more today', pg_temp.typed(32, '{"email": "again46@example.test"}'), false);
update app.kit_lead_opt set value = 0 where key = 'capture_on';
select test.eq('switched off: nothing is kept', pg_temp.typed(8, '{"email": "off46@example.test"}'), false);
drop function app.dash_wins(timestamptz);

