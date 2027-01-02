-- kit sign-docs-chase: reminders by themselves after 2, 5 and 10 days, then one call, and nothing once it is signed or withdrawn.
select test.suite('kit sign docs chase');
create temp table c as select gen_random_uuid() id, n from generate_series(1, 3) n;
insert into app.sign_doc (id, title, status, desk, file_key, file_sha256, bytes, pages, sent_key, sent_sha256, sent_at)
  select id, 'Terms ' || n, 'sent', 'sales', 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('a', 64), 9, 1, 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('b', 64), now() - case n when 3 then interval '60 days' else interval '0' end from c;
insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count, link_until) select id, 0, 'Wanda Waits', 'wanda' || n || '@example.test', now(), 1, now() + interval '14 days' from c;
create function pg_temp.run() returns text language sql as $$ select coalesce(string_agg((m ->> 'code') || ' ' || (m ->> 'to'), ', ' order by m ->> 'to'), '') from jsonb_array_elements(app.sign_docs_chase()) m where m ->> 'to' like 'wanda%' $$;
create function pg_temp.back(p_days integer, n_ integer default 1) returns void language sql as $$ update app.sign_doc_signer set told_at = now() - make_interval(days => p_days) where doc_id = (select id from c where n = n_) $$;
create function pg_temp.log(p text, n_ integer default 1) returns bigint language sql as $$ select count(*) from app.fx_sign_log where doc_id = (select id from c where n = n_) and what like p $$;
select test.eq('nothing on the day it was sent', pg_temp.run(), '');
select pg_temp.back(1); select test.eq('nor the day after', pg_temp.run(), '');
select pg_temp.back(2); select test.eq('two days: a reminder', pg_temp.run(), 'document_reminder wanda1@example.test');
select test.eq('a second run the same day sends nothing', pg_temp.run(), '');
select pg_temp.back(3); select test.eq('three days later the second', pg_temp.run(), 'document_reminder wanda1@example.test');
select pg_temp.back(4); select test.eq('not yet the third', pg_temp.run(), '');
update app.sign_doc_signer set link_until = now() - interval '1 hour' where doc_id = (select id from c where n = 1);
select pg_temp.back(5); select test.eq('five days later the third', pg_temp.run(), 'document_reminder wanda1@example.test');
select test.ok('its link works again', (select link_until > now() + interval '13 days' from app.sign_doc_signer where doc_id = (select id from c where n = 1)));
select pg_temp.back(4); select test.eq('then no more emails', pg_temp.run(), '');
select test.eq('but one To do to call', pg_temp.log('todo sales: Call Wanda Waits: DOC-% is not signed yet'), 1::bigint);
select pg_temp.run(); select test.eq('only one', pg_temp.log('todo sales: Call %'), 1::bigint);
select test.eq('a document of 60 days ago is left alone', (select told_count from app.sign_doc_signer where doc_id = (select id from c where n = 3)), 1);
-- the first email never went out
update app.sign_doc_signer set told_at = null, told_count = 0 where doc_id = (select id from c where n = 2);
select test.eq('an email that did not go out goes out', pg_temp.run(), 'document_to_sign wanda2@example.test');
create function pg_temp.lost() returns void language sql as $$ update app.sign_doc_signer set told_at = null, told_count = greatest(0, told_count - 1) where doc_id = (select id from c where n = 2) $$;
select pg_temp.lost(); select test.eq('and is tried again', pg_temp.run(), 'document_to_sign wanda2@example.test');
update app.sign_doc_signer set told_count = 3 where doc_id = (select id from c where n = 2);
select pg_temp.lost(); select test.eq('a reminder that did not go out too', pg_temp.run(), 'document_reminder wanda2@example.test');
select pg_temp.lost(); select test.eq('three times, then no more', pg_temp.run(), '');
select test.eq('a person calls', pg_temp.log('todo sales: Call %', 2), 1::bigint);
update app.sign_doc set status = 'withdrawn', withdrawn_at = now() where id = (select id from c where n = 2);
select test.eq('withdrawn: the To do closes', pg_temp.log('over: Call Wanda Waits: %', 2), 1::bigint);
update app.sign_doc_signer set signed_at = now() where doc_id = (select id from c where n = 1);
select test.eq('signed: the To do closes', pg_temp.log('over: Call Wanda Waits: %'), 1::bigint);
-- the signer deletes their account while the To do is open
update app.sign_doc_signer set call_on = now(), name = 'Wanda Waits' where doc_id = (select id from c where n = 3);
update app.sign_doc_signer set name = 'Deleted account 0', email = 'deleted@example.test' where doc_id = (select id from c where n = 3);
select test.eq('an account that goes away closes it, with the old name', pg_temp.log('over: Call Wanda Waits: %', 3), 1::bigint);
select pg_temp.back(9, 3); select test.eq('and nobody is chased any more', pg_temp.run(), '');
