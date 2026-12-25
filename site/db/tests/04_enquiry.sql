-- 04: the enquiry rules: a way to reply, one enquiry per person per day, consent for Almash only, the rate limit,
-- the to-do that closes itself.
select test.suite('04 enquiry');
select test.mk_staff('olga', 'admin', true);
select test.throws('an enquiry needs a way to reply', $$select app.enquiry_submit('{"name":"No Contact","message":"hi"}')$$, 'email address or a phone number');
select test.throws('a bad email is refused in plain words', $$select app.enquiry_submit('{"name":"X","email":"nope"}')$$, 'not valid');
select test.throws('a bad phone is refused', $$select app.enquiry_submit('{"name":"X","phone":"12345"}')$$, 'not valid');

create temp table t_e as select app.enquiry_submit('{"name":"Rita Example","email":"Rita@Example.test","message":"A question","topic":"partnership","brand":"zillions","consent_marketing":true,"consent_text":"Yes","address_key":"addr1",
  "emails":[{"to":"enquirer","subject":"We got your message","html":"<p>h</p>","text":"t","template":"enquirer_request_received"},{"to":"staff","subject":"New enquiry","html":"<p>s</p>","text":"s","template":"staff_enquiry_new"}]}') as r;
grant select on t_e to public;
select test.eq('the enquiry is stored with its brand tag and a lower-case email', (select brand_id || '/' || email || '/' || topic from app.lead where id = ((select r from t_e)->>'id')::uuid), 'zillions/rita@example.test/partnership');
select test.eq('sending the same form again the same day is one enquiry', (app.enquiry_submit('{"name":"Rita Example","email":"rita@example.test","message":"Again","brand":"zillions","address_key":"addr1"}')->>'duplicate')::boolean, true);
select test.eq('there is one lead', (select count(*) from app.lead where email = 'rita@example.test'), 1::bigint);
select test.eq('consent is recorded for Almash, never for the brand the enquiry is about', (select string_agg(brand_id || ':' || channel || ':' || status || ':' || basis, ',') from app.contact_consent where email = 'rita@example.test'), 'almash:email:granted:express');
select test.eq('an unticked box records no consent', (select count(*) from app.contact_consent c where c.email = 'p1@example.test'), 0::bigint);
select test.eq('the enquirer gets one transactional email', (select count(*) from app.notification_outbox where to_address = 'rita@example.test' and category = 'transactional' and template = 'enquirer_request_received'), 1::bigint);
select test.eq('each admin gets the staff notice', (select count(*) from app.notification_outbox o where o.template = 'staff_enquiry_new' and o.category = 'staff' and o.lead_id = ((select r from t_e)->>'id')::uuid and o.to_address = 'olga@example.test'), 1::bigint);
select test.eq('a reply to-do opened', (select count(*) from app.todo where lead_id = ((select r from t_e)->>'id')::uuid and done_at is null), 1::bigint);
select test.eq('the to-do title holds the first name only', (select title from app.todo where lead_id = ((select r from t_e)->>'id')::uuid), 'Reply to the enquiry from Rita');
select test.ok('active staff got an alert', exists (select 1 from app.alert where code = 'enquiry_new' and staff_id = test.id('staff:olga')));
select test.ok('the live topics were bumped', (select version from app.live_topic where topic = 'leads') > 0);

-- an unknown brand falls back to Almash rather than failing the form
select app.enquiry_submit('{"name":"U","email":"u@example.test","brand":"nope"}');
select test.eq('an unknown brand is tagged almash', (select brand_id from app.lead where email = 'u@example.test'), 'almash');
-- a name that is really an email never reaches a title
select app.enquiry_submit('{"name":"spam@example.test","email":"s2@example.test"}');
select test.eq('a name that is an address never reaches a to-do title', (select count(*) from app.todo where title like '%@%'), 0::bigint);

-- the rate limit: 5 an hour per address by default
select app.enquiry_submit(jsonb_build_object('name', 'R', 'email', 'r' || i || '@example.test', 'address_key', 'flood')) from generate_series(1, 5) i;
select test.throws('the sixth enquiry in an hour from one address is refused', $$select app.enquiry_submit('{"name":"R","email":"r6@example.test","address_key":"flood"}')$$, 'a lot of messages');

-- status, notes, assignment
select test.lives('staff move an enquiry', format($$select app.door(%L, 'aal2', 'staff_do', 'enquiry_status', '{"id":"%s","status":"contacted"}')$$, test.id('staff:olga'), (select r from t_e)->>'id'));
select test.eq('answering closes the reply to-do by itself', (select count(*) from app.todo where lead_id = ((select r from t_e)->>'id')::uuid and done_at is null), 0::bigint);
select test.ok('last contact is stamped', (select last_contact_at is not null from app.lead where id = ((select r from t_e)->>'id')::uuid));
create temp table t_same as select count(*) n from app.activity;
select test.lives('the same status and owner can be saved again', format($$select app.enquiry_set_status(%1$L, 'contacted', null), app.enquiry_assign(%1$L, (select owner_id from app.lead where id = %1$L), null)$$, (select r from t_e)->>'id'));
select test.eq('and writes no activity line', (select count(*) from app.activity), (select n from t_same));
select test.lives('a new status is saved', format($$select app.enquiry_set_status(%L, 'qualified', null)$$, (select r from t_e)->>'id'));
select test.eq('and writes one', (select count(*) from app.activity), (select n + 1 from t_same));
select test.throws('a status that is not on the list is refused', format($$select app.enquiry_set_status(%L, 'maybe', null)$$, (select r from t_e)->>'id'), 'not one of the choices');
select test.throws('an empty note is refused', format($$select app.enquiry_add_note(%L, '  ', null)$$, (select r from t_e)->>'id'), 'Write the note');
select test.lives('a note is added', format($$select app.door(%L, 'aal2', 'staff_do', 'enquiry_note', '{"id":"%s","body":"Called back."}')$$, test.id('staff:olga'), (select r from t_e)->>'id'));
select test.eq('the detail shows the note with who wrote it', (app.enquiry_get(jsonb_build_object('id', (select r from t_e)->>'id'))->'notes'->0->>'by'), 'olga');
select test.throws('assigning to someone who is not staff is refused', format($$select app.enquiry_assign(%L, %L, null)$$, (select r from t_e)->>'id', test.id('staff:ghost')), 'not active staff');
select test.ok('staff writes through the door are audited', exists (select 1 from app.audit_log where action = 'staff_do' and subject = 'enquiry_note'));
select test.eq('the list is newest first', (select (app.enquiries_list('{}')->'rows'->0->>'created_at') >= (app.enquiries_list('{}')->'rows'->1->>'created_at')), true);
