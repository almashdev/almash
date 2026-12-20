-- kit data-checks (REQ-029): the registry runs each check, a warning can be put off or confirmed, a blocking one cannot.
select test.suite('kit data checks');
create table app.dc_person (id uuid primary key, name text, phone text, postal text, payout_name text);
insert into app.dc_person values
  ('00000000-0000-4000-8000-0000000000d1', 'Sam Lee', '416 555 0100', 'V5K 0A1', 'Ana Diaz'),
  ('00000000-0000-4000-8000-0000000000d2', 'Ana Diaz', '+1 416 555 0101', 'M5V 2T6', 'DIAZ ANA');
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-0000000000d9', 'dc-admin@example.test', 'Dee Admin', 'admin', false, true);
create function app.dc_person_region(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when app.dc_postal_province(x.postal) is distinct from 'ON' then app.dc_issue('Address outside Ontario.', 'Correct the address.', x.postal) end from app.dc_person x where x.id = p $$;
create function app.dc_person_phone(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when not app.dc_phone_ok(x.phone) then app.dc_issue('Phone not valid.', 'Add the area code.', x.phone) end from app.dc_person x where x.id = p $$;
create function app.dc_person_payout_name(p uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when not app.dc_same_name(x.name, x.payout_name) then app.dc_issue('Payout name differs.', 'Use your own account.', x.payout_name) end from app.dc_person x where x.id = p $$;
insert into app.data_check (key, subject, severity, label, sort) values
  ('person_region', 'person', 'warning', 'Address outside the region', 1),
  ('person_phone', 'person', 'warning', 'Phone not valid', 2),
  ('person_payout_name', 'person', 'blocking', 'Payout name does not match', 3);

select test.eq('postal to province', app.dc_postal_province('m5v 2t6') || app.dc_postal_province('V5K0A1'), 'ONBC');
select test.eq('not a postal code', app.dc_postal_province('90210'), null::text);
select test.eq('phones: E.164, spaced, short, bad area code', array[app.dc_phone_ok('+14165550100'), app.dc_phone_ok('(416) 555-0100'), app.dc_phone_ok('555 0100'), app.dc_phone_ok('016 555 0100')], array[true, true, false, false]);
select test.eq('names: order and case ignored, other person differs', array[app.dc_same_name('Sam K. Lee', 'LEE SAM'), app.dc_same_name('Sam Lee', 'Ana Diaz')], array[true, false]);

set role service_role;
select test.eq('a clean record has no issues', jsonb_array_length(app.data_issues_of('person', '00000000-0000-4000-8000-0000000000d2')), 0);
select test.eq('the out of region and payout name issues show, in order', (select string_agg(x ->> 'key', ',') from jsonb_array_elements(app.data_issues_of('person', '00000000-0000-4000-8000-0000000000d1')) x), 'person_region,person_payout_name');
select test.throws('a blocking issue cannot be put off', $$select app.data_check_answer_do('person_payout_name', '00000000-0000-4000-8000-0000000000d1', 'later', null, null)$$, 'cannot be put off');
select test.throws('correct needs a reason', $$select app.data_check_answer_do('person_region', '00000000-0000-4000-8000-0000000000d1', 'correct', 'no', '00000000-0000-4000-8000-0000000000d9')$$, 'Say why');
select test.throws('only staff confirm correct', $$select app.data_check_answer_do('person_region', '00000000-0000-4000-8000-0000000000d1', 'correct', 'Moved for work', null)$$, 'Only staff');
select app.data_check_answer_do('person_region', '00000000-0000-4000-8000-0000000000d1', 'later', null, null, 2);
select test.eq('later hides the warning', jsonb_array_length(app.data_issues_of('person', '00000000-0000-4000-8000-0000000000d1')), 1);
select test.eq('a reminder reopens later answers and returns the issues', jsonb_array_length(app.data_check_reminder_ok('person', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d9')), 2);
select test.throws('one reminder a day', $$select app.data_check_reminder_ok('person', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d9')$$, 'last day');
select app.data_check_answer_do('person_region', '00000000-0000-4000-8000-0000000000d1', 'correct', 'Lives in BC, works remotely', '00000000-0000-4000-8000-0000000000d9');
select test.eq('correct hides it while the value is the same', jsonb_array_length(app.data_issues_of('person', '00000000-0000-4000-8000-0000000000d1')), 1);
reset role;
update app.dc_person set postal = 'T2P 1J9' where id = '00000000-0000-4000-8000-0000000000d1';
set role service_role;
select test.eq('a changed value reopens it', jsonb_array_length(app.data_issues_of('person', '00000000-0000-4000-8000-0000000000d1')), 2);
select test.throws('nothing open: no reminder', $$select app.data_check_reminder_ok('person', '00000000-0000-4000-8000-0000000000d2', null)$$, 'Nothing is open');
select test.eq('every registry row has its function', (select count(*)::int from app.data_check_unwired()), 0);
reset role;
insert into app.data_check (key, subject, severity, label, sort) values ('person_unwired', 'person', 'warning', 'Not built yet', 9);
set role service_role;
select test.eq('a row with no function is listed and skipped, never an error', (select string_agg(k, ',') from app.data_check_unwired() k) || ':' || jsonb_array_length(app.data_issues_of('person', '00000000-0000-4000-8000-0000000000d2')), 'person_unwired:0');
reset role;
delete from app.data_check where key = 'person_unwired';
select test.eq('browser roles have no grant', has_function_privilege('anon', 'app.data_issues_of(text, uuid)', 'execute') or has_table_privilege('authenticated', 'app.data_check_answer', 'select'), false);
select test.eq('row security is on', (select bool_and(relrowsecurity) from pg_class where oid in ('app.data_check'::regclass, 'app.data_check_answer'::regclass, 'app.data_check_reminder'::regclass)), true);
