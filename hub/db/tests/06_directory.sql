-- 06: the customer directory and CASL (6.7): automatic links only on verified email at both ends, suggestions for
-- everything else, removal on delete, and no bulk contact details.
select test.suite('06 directory');

select test.mk_business('dira');
select test.mk_business('dirb');
select test.mk_business('dirc');
select test.mk_staff('dir_dan');
select test.mk_staff('dir_owner_ola', true);
select test.grant(test.id('staff:dir_dan'), 'dira', 'admin');
select test.grant(test.id('staff:dir_dan'), 'dirb', 'admin');

set role hub_app;
select app.sync_customers('dira', '[
  {"id":"a1","kind":"customer","name":"Pat Doe","email":" Pat@Example.test ","email_verified":true,"phone":"+14165550101","phone_verified":true},
  {"id":"a2","kind":"customer","name":"Lee Roe","email":"lee@example.test","email_verified":false},
  {"id":"a3","kind":"supplier","name":"Kim Poe","phone":"+14165550103"}]', 'c1');
select app.sync_customers('dirb', '[
  {"id":"b1","name":"Pat D.","email":"pat@example.test","email_verified":true},
  {"id":"b2","name":"Lee R.","email":"lee@example.test","email_verified":true},
  {"id":"b3","name":"K. Poe","phone":"+14165550103","phone_verified":true},
  {"id":"b4","name":"Pat Again","email":"pat@example.test","email_verified":false}]', 'c1');
reset role;

select test.eq('verified email at both ends links automatically',
  (select count(distinct person_id) from hub.person_link where (business, customer_id) in (('dira','a1'),('dirb','b1'))), 1::bigint);
select test.eq('that link is recorded as auto_email', (select linked_by from hub.person_link where business = 'dirb' and customer_id = 'b1'), 'auto_email');
select test.eq('emails are stored lowercased and trimmed', (select value_norm from hub.person_key k join hub.person_link l on l.person_id = k.person_id where l.business = 'dira' and l.customer_id = 'a1' and k.kind = 'email'), 'pat@example.test');
select test.ok('an email verified here but not at the other business is only a suggestion',
  (select person_id from hub.person_link where business = 'dira' and customer_id = 'a2') <> (select person_id from hub.person_link where business = 'dirb' and customer_id = 'b2')
  and exists (select 1 from hub.person_link_suggestion where business = 'dirb' and customer_id = 'b2' and decided is null));
select test.ok('a phone-only match is only a suggestion',
  (select person_id from hub.person_link where business = 'dira' and customer_id = 'a3') <> (select person_id from hub.person_link where business = 'dirb' and customer_id = 'b3')
  and exists (select 1 from hub.person_link_suggestion where business = 'dirb' and customer_id = 'b3' and reason = 'same phone number'));
select test.ok('an unverified email is only a suggestion', exists (select 1 from hub.person_link_suggestion where business = 'dirb' and customer_id = 'b4'));

set role hub_app;
select test.eq('the suggestions are listed for a member', jsonb_array_length(app.suggestions_open(test.id('staff:dir_dan'))), 3);
select app.suggestion_decide(test.id('staff:dir_dan'), (select (x ->> 'id')::bigint from jsonb_array_elements(app.suggestions_open(test.id('staff:dir_dan'))) x where x ->> 'customer_id' = 'b3'), 'linked');
reset role;
select test.eq('confirming a suggestion links the two customers',
  (select count(distinct person_id) from hub.person_link where (business, customer_id) in (('dira','a3'),('dirb','b3'))), 1::bigint);
select test.ok('the confirmed link is by staff and audited',
  (select linked_by from hub.person_link where business = 'dirb' and customer_id = 'b3') = 'staff'
  and exists (select 1 from hub.audit_log where action = 'person_link' and detail ->> 'customer_id' = 'b3'));
select test.eq('the empty person left behind is removed', (select count(*) from hub.person p where not exists (select 1 from hub.person_link l where l.person_id = p.id) and p.merged_into is null), 0::bigint);

-- delete
set role hub_app;
select app.sync_customers('dira', '[{"id":"a2","deleted":true}]', 'c2');
reset role;
select test.eq('a deleted customer loses its link', (select count(*) from hub.person_link where business = 'dira' and customer_id = 'a2'), 0::bigint);
select test.eq('a person whose last link went is removed with their keys and the suggestions pointing at them',
  (select count(*) from hub.person_key where value_norm = 'lee@example.test') + (select count(*) from hub.person_link_suggestion where customer_id = 'b2'), 0::bigint);

-- visibility and the 50-key cap
set role hub_app;
select test.eq('a staff member finds people only in their businesses', jsonb_array_length(app.people_search(test.id('staff:dir_dan'), 'pat')), 2);
select test.eq('a search needs three characters', jsonb_array_length(app.people_search(test.id('staff:dir_dan'), 'pa')), 0);
reset role;
select app.sync_customers('dirc', (select jsonb_agg(jsonb_build_object('id', 'm' || g, 'name', 'Many ' || g, 'email', 'many' || g || '@example.test', 'email_verified', true, 'phone', '+1647555' || lpad(g::text, 4, '0'))) from generate_series(1, 150) g), 'c1');
set role hub_app;
select test.eq('at most 25 people in one call', jsonb_array_length(app.people_search(test.id('staff:dir_owner_ola'), 'many')), 25);
select test.eq('no call returns more than 50 person keys (rule 3); here the cap is reached exactly',
  (select sum(jsonb_array_length(x -> 'keys')) from jsonb_array_elements(app.people_search(test.id('staff:dir_owner_ola'), 'many')) x), 50::numeric);
reset role;
do $$
declare v uuid := (select person_id from hub.person_link where business = 'dirc' limit 1);
begin
  perform test.eq('a person only in a business without a membership is not shown', app.person_get(test.id('staff:dir_dan'), v), null);
  perform test.ok('the owner sees them', app.person_get(test.id('staff:dir_owner_ola'), v) is not null);
end $$;
