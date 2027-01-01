-- mail-aside.sql.tmpl: what was set aside is shown with its reason, and a person passes it on once (REQ-150). Runs after mail-answer.sql.
select test.suite('kit mail aside');
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'desk@example.com', 'subject', p_subject, 'body', 'Words and the old email', 'words', 'Words', 'received_at', now()) || p_more) $$;
create function pg_temp.press(p_id text) returns jsonb language sql as $$ select app.inbound_mail_customer(jsonb_build_object('id', (select id from app.inbound_mail where message_id = p_id)), '55000000-0000-4000-8000-000000000001') $$;
delete from app.inbound_mail;
select pg_temp.mail('<a1>', 'lost@example.net', 'Newsletter idea', '{"why": "pitch"}');
select pg_temp.mail('<a2>', 'one@example.com', 'Away', '{"why": "automatic", "automated": true}');
select pg_temp.mail('<a3>', 'login@example.net', 'A sign-in code', '{"why": "code"}');
select pg_temp.mail('<a4>', 'real@example.net', 'Hello');
update app.inbound_mail set received_at = now() - interval '40 days' where message_id = '<a1>';
update app.inbound_mail set received_at = now() - interval '2 days' where message_id = '<a2>';
select test.eq('newest first, each with its reason, without what was answered', (select string_agg(r ->> 'why', ',' order by n) from jsonb_array_elements(app.inbound_mail_list('aside') -> 'rows') with ordinality x(r, n)), 'code,automatic,pitch');
select test.eq('the page after it', (select string_agg(r ->> 'why', ',') from jsonb_array_elements(app.inbound_mail_list('aside', now() - interval '3 days') -> 'rows') r), 'pitch');
select test.eq('the other lists stay as they were', (select count(*)::int from jsonb_array_elements(app.inbound_mail_list('filed') -> 'rows')), 1);
select test.eq('This is a customer: a lead', pg_temp.press('<a1>') ->> 'ok', 'true');
select test.eq('with their words and the note an email gets', (select concat_ws('|', m.status, m.why, m.how, l.email, l.message, l.source) from app.inbound_mail m join app.lead l on l.id = m.lead_id where m.message_id = '<a1>'), 'filed|by a person|lost@example.net|Newsletter idea' || E'\n\n' || 'Words|email');
select test.eq('a sign-in code keeps no words', (select words from app.inbound_mail where message_id = '<a3>'), null);
select test.throws('never twice', $$ select pg_temp.press('<a1>') $$, 'That email is with the team already.');
select test.eq('one lead', (select count(*)::int from app.lead where email = 'lost@example.net'), 1);
select test.throws('nor one that was answered', $$ select pg_temp.press('<a4>') $$, 'That email is with the team already.');
select test.throws('a sign-in code has nobody to answer', $$ select pg_temp.press('<a3>') $$, 'Nobody can be answered at that address.');
select test.throws('staff only', $$ select app.inbound_mail_customer(jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<a3>')), gen_random_uuid()) $$, 'You do not have access.');
select test.throws('an email that is gone', $$ select app.inbound_mail_customer(jsonb_build_object('id', gen_random_uuid()), '55000000-0000-4000-8000-000000000001') $$, 'There is no such email.');
update app.inbound_mail set created_at = now() - interval '31 days' where message_id = '<a2>';
-- an email from before the words were kept: nothing happens until the quoted rest is cut
update app.inbound_mail set words = null where message_id = '<a2>';
select test.eq('an older email gives its text to be cut', pg_temp.press('<a2>'), '{"ok": false, "cut": "Words and the old email"}'::jsonb);
select test.eq('and is still set aside', (select status || coalesce(lead_id::text, '') from app.inbound_mail where message_id = '<a2>'), 'system');
select app.inbound_mail_customer(jsonb_build_object('id', (select id from app.inbound_mail where message_id = '<a2>'), 'words', 'Words'), '55000000-0000-4000-8000-000000000001');
select test.ok('then the lead holds only their own words', (select l.message like '%Words' and l.message not like '%old email%' from app.inbound_mail m join app.lead l on l.id = m.lead_id where m.message_id = '<a2>'));
select test.ok('a customer we know keeps their name, and an old email is not cleared on the way', (select m.person = 'p1' and m.created_at > now() - interval '1 minute' and l.path like '%Theirs: KT-2001.' from app.inbound_mail m join app.lead l on l.id = m.lead_id where m.message_id = '<a2>'));
select pg_temp.mail('<b' || n || '>', 'loop2@example.net', 'Re: hi') from generate_series(1, 21) n;
select test.eq('too many in a day is set aside', (select why from app.inbound_mail where message_id = '<b21>'), 'too many');
select test.eq('and a person still gets it through', pg_temp.press('<b21>') ->> 'ok', 'true');
select test.eq('who pressed it is kept', (select count(*)::int from app.audit_log where action = 'mail.customer' and actor = '55000000-0000-4000-8000-000000000001'), 3);
select test.ok('browsers cannot', not (has_function_privilege('anon', 'app.inbound_mail_customer(jsonb, uuid)', 'execute') or has_function_privilege('authenticated', 'app.inbound_mail_customer(jsonb, uuid)', 'execute')));
