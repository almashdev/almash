-- kit sign-docs: who sees what, the private links, more than one signer, the limits, and signed records nobody can change.
select test.suite('kit sign-docs');
create function pg_temp.refused(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'it worked'; exception when others then return sqlerrm; end $$;
insert into app.staff (id, name, email, role) values ('00000000-0000-4000-8000-000000530001', 'Sal Sales', 'sal-sd@example.test', 'sales'), ('00000000-0000-4000-8000-000000530002', 'Olly Ops', 'olly-sd@example.test', 'ops'), ('00000000-0000-4000-8000-000000530003', 'Ada Admin', 'ada-sd@example.test', 'admin');
insert into app.fx_signer (id, kind, name, email, business, desk) values ('00000000-0000-4000-8000-000000530011', 'client', 'Cora Client', 'cora@example.test', 'Cora Inc', 'sales'), ('00000000-0000-4000-8000-000000530012', 'supplier', 'Sam Supplier', 'sup@example.test', 'Sam Supplies', 'ops');
create function pg_temp.d(p_role text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.sign_docs_door(p_name, p, case p_role when 'sales' then '00000000-0000-4000-8000-000000530001' when 'ops' then '00000000-0000-4000-8000-000000530002' else '00000000-0000-4000-8000-000000530003' end::uuid, p_role) $$;
create function pg_temp.up(p_role text, p jsonb default '{}') returns text language sql as $$ select pg_temp.d(p_role, 'sign_doc_new', jsonb_build_object('title', 'Service agreement', 'file_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 2,
  'signers', '[{"name":"Una First","email":"Una@example.test"},{"name":"Duo Second","email":"duo@example.test"}]'::jsonb) || p) ->> 'id' $$;
create function pg_temp.f(p_id text, p_kind text, p_n integer, p_more jsonb default '{}') returns jsonb language sql as $$ select jsonb_build_object('id', p_id, 'kind', p_kind, 'who', 'signer', 'n', p_n, 'page', 1, 'x', 0.1, 'y', 0.5, 'w', 0.3, 'h', 0.05) || p_more $$;
create function pg_temp.save(p_role text, p_id text, p jsonb) returns jsonb language sql as $$ select pg_temp.d(p_role, 'sign_doc_save', jsonb_build_object('id', p_id) || p) $$;
create function pg_temp.send(p_role text, p_id text) returns jsonb language sql as $$ select pg_temp.d(p_role, 'sign_doc_send', jsonb_build_object('id', p_id, 'updated_at', (select updated_at from app.sign_doc where id = p_id::uuid), 'sent_key', 'sign/2027/01/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64))) $$;
create function pg_temp.act(p_role text, p_id text, p_what text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.d(p_role, 'sign_doc_act', jsonb_build_object('id', p_id, 'what', p_what) || p) $$;
create function pg_temp.tok(p_mail jsonb, n integer) returns text language sql as $$ select split_part(p_mail #>> array['mail', n::text, 'vars', 'path'], '/', 3) $$;
create function pg_temp.sign(p_token text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.sign_sign(p_token, jsonb_build_object('method', 'typed', 'signed_name', p_name, 'consent', true, 'consent_text', 'I agree to sign.', 'file_sha256', repeat('b', 64), 'values', '{}'::jsonb, 'ip', '203.0.113.9', 'user_agent', 'Test phone') || p) $$;
create function pg_temp.ready(p_role text, p jsonb default '{}') returns text language plpgsql as $$ declare v text := pg_temp.up(p_role, p); begin
  perform pg_temp.save(p_role, v, jsonb_build_object('fields', (select jsonb_agg(pg_temp.f('s' || place, 'signature', place)) from app.sign_doc_signer where doc_id = v::uuid))); return v; end $$;
create temp table sd (k text primary key, v text);
create function pg_temp.v(p text) returns text language sql as $$ select v from sd where k = p $$;

-- ---------------------------------------------------------------- who may see and send what
select test.ok('a role without access gets nothing', pg_temp.refused($q$ select pg_temp.d('finance', 'sign_docs') $q$) like 'You do not have access%');
select test.ok('no role gets nothing', pg_temp.refused($q$ select app.sign_docs_door('sign_docs', '{}', null, null) $q$) like 'You do not have access%');
insert into sd values ('sales', pg_temp.up('sales')), ('ops', pg_temp.up('ops')), ('client', pg_temp.up('admin', '{"signers":[{"name":"Cora Client","email":"cora@example.test","party_kind":"client","party_id":"00000000-0000-4000-8000-000000530011"}]}'));
create function pg_temp.sees(p_role text) returns text language sql as $$ select coalesce(string_agg(sd.k, ',' order by sd.k), '') from jsonb_array_elements(pg_temp.d(p_role, 'sign_docs')) x join sd on sd.v = x ->> 'id' $$;
select test.eq('Sales see their desk, also what an Admin made for a client', pg_temp.sees('sales'), 'client,sales');
select test.eq('Operations see theirs', pg_temp.sees('ops'), 'ops');
select test.eq('an Admin sees all', pg_temp.sees('admin'), 'client,ops,sales');
select test.eq('a document of another desk is not found', pg_temp.refused($q$ select pg_temp.d('ops', 'sign_doc', jsonb_build_object('id', pg_temp.v('sales'))) $q$), 'That document was not found.');
select test.eq('its file neither', pg_temp.refused($q$ select pg_temp.d('ops', 'sign_doc_file', jsonb_build_object('id', pg_temp.v('sales'))) $q$), 'That document was not found.');
select test.eq('nor any change', pg_temp.refused($q$ select pg_temp.act('ops', pg_temp.v('sales'), 'withdraw') $q$), 'That document was not found.');
select test.eq('Sales find their own people only', pg_temp.d('sales', 'sign_people', '{"q":"example.test"}') #>> '{0,name}', 'Cora Client');
select test.ok('Operations cannot pick a client', pg_temp.refused($q$ select pg_temp.up('ops', '{"signers":[{"name":"Cora Client","email":"cora@example.test","party_kind":"client","party_id":"00000000-0000-4000-8000-000000530011"}]}') $q$) like 'You cannot send a document to Cora Client%');
select test.eq('the list finds a document by its signer', (select count(*) from jsonb_array_elements(pg_temp.d('admin', 'sign_docs', '{"q":"cora"}')) x where x ->> 'id' = pg_temp.v('client')), 1::bigint);

-- the desk is the one of the upload, whoever saves it later; a colleague of the desk may keep somebody they could not have picked
insert into sd values ('keep', pg_temp.up('ops'));
select pg_temp.save('admin', pg_temp.v('keep'), '{"signers":[{"name":"Cora Client","email":"cora@example.test","party_kind":"client","party_id":"00000000-0000-4000-8000-000000530011"}]}');
select test.eq('an Admin''s save leaves the document at its desk', (select desk from app.sign_doc where id = pg_temp.v('keep')::uuid), 'ops');
select test.ok('and the desk can go on with the people on it', (pg_temp.save('ops', pg_temp.v('keep'), '{"signers":[{"name":"Cora Client","email":"cora@example.test","party_kind":"client","party_id":"00000000-0000-4000-8000-000000530011"}]}') ->> 'ok')::boolean);
select test.ok('but not with somebody else', pg_temp.refused($q$ select pg_temp.save('sales', pg_temp.v('sales'), '{"signers":[{"name":"Sam Supplier","email":"sup@example.test","party_kind":"supplier","party_id":"00000000-0000-4000-8000-000000530012"}]}') $q$) like 'You cannot send a document to Sam Supplier%');

-- ---------------------------------------------------------------- the draft
select test.ok('a title with a web address is refused', pg_temp.refused($q$ select pg_temp.up('sales', '{"title":"Win at prize.example"}') $q$) like 'Write the title without%');
select test.ok('a name with a link is refused', pg_temp.refused($q$ select pg_temp.up('sales', '{"signers":[{"name":"see www.x","email":"a@example.test"}]}') $q$) like 'Write the name without%');
select test.ok('the same person twice is refused', pg_temp.refused($q$ select pg_temp.up('sales', '{"signers":[{"name":"Una First","email":"una@example.test"},{"name":"una first","email":"UNA@example.test"}]}') $q$) like '%on the list twice.');
select test.ok('eleven signers are refused', pg_temp.refused($q$ select pg_temp.up('sales', jsonb_build_object('signers', (select jsonb_agg(jsonb_build_object('name', 'Person ' || i, 'email', i || '@example.test')) from generate_series(1, 11) i))) $q$) like 'Name 1 to 10%');
select test.ok('a place outside its page is refused', pg_temp.refused($q$ select pg_temp.save('sales', pg_temp.v('sales'), jsonb_build_object('fields', jsonb_build_array(pg_temp.f('s0', 'signature', 0, '{"x":0.9}')))) $q$) like '%outside its page%');
select test.ok('a place for somebody not on the list is refused', pg_temp.refused($q$ select pg_temp.save('sales', pg_temp.v('sales'), jsonb_build_object('fields', jsonb_build_array(pg_temp.f('s0', 'signature', 2)))) $q$) like '%not on the list of signers%');
select test.ok('we cannot sign for somebody', pg_temp.refused($q$ select pg_temp.save('sales', pg_temp.v('sales'), jsonb_build_object('fields', jsonb_build_array(pg_temp.f('s0', 'signature', 0, '{"who":"us"}')))) $q$) like '%not complete%');
select pg_temp.save('sales', pg_temp.v('sales'), jsonb_build_object('fields', jsonb_build_array(pg_temp.f('s0', 'signature', 0), pg_temp.f('a0', 'text', 0, '{"label":"Address","required":true}'), pg_temp.f('u0', 'text', 0, '{"who":"us"}'))));
select test.eq('everyone needs a place to sign', pg_temp.refused($q$ select pg_temp.send('sales', pg_temp.v('sales')) $q$), 'Add a place for the signature of Duo Second.');
select pg_temp.save('sales', pg_temp.v('sales'), jsonb_build_object('fields', (select fields || jsonb_build_array(pg_temp.f('s1', 'signature', 1), pg_temp.f('b1', 'text', 1, '{"label":"Shoe size"}')) from app.sign_doc where id = pg_temp.v('sales')::uuid)));
select test.ok('an empty place of ours stops it', pg_temp.refused($q$ select pg_temp.send('sales', pg_temp.v('sales')) $q$) like 'Fill in the places that are ours%');
select pg_temp.save('sales', pg_temp.v('sales'), jsonb_build_object('after_note', 'Set up the account', 'fields', (select jsonb_agg(case when f ->> 'id' = 'u0' then f || '{"value":"Kit"}' else f end) from app.sign_doc, jsonb_array_elements(fields) f where id = pg_temp.v('sales')::uuid)));
select test.ok('a draft that changed since the PDF was made is not sent', pg_temp.refused($q$ select pg_temp.d('sales', 'sign_doc_send', jsonb_build_object('id', pg_temp.v('sales'), 'updated_at', now() - interval '1 day')) $q$) like 'Someone changed%');
select test.ok('taking a signer away needs their places gone too', pg_temp.refused($q$ select pg_temp.save('sales', pg_temp.v('sales'), '{"signers":[{"name":"Una First","email":"una@example.test"}]}') $q$) like '%not on the list of signers%');

-- ---------------------------------------------------------------- sent: links, reminders
create temp table sent as select pg_temp.send('sales', pg_temp.v('sales')) r;
insert into sd select 'una', pg_temp.tok(r, 0) from sent union all select 'duo', pg_temp.tok(r, 1) from sent;
select test.ok('each signer gets their own link', (select jsonb_array_length(r -> 'mail') = 2 and r #>> '{mail,0,to}' = 'una@example.test' and length(pg_temp.v('una')) = 64 and pg_temp.v('una') <> pg_temp.v('duo') from sent));
select test.eq('no link is stored', (select count(*) from app.sign_doc d join app.sign_doc_signer s on s.doc_id = d.id where to_jsonb(d)::text || to_jsonb(s)::text like '%' || pg_temp.v('una') || '%'), 0::bigint);
select test.ok('a sent document does not change', pg_temp.refused($q$ select pg_temp.save('sales', pg_temp.v('sales'), '{"fields":[]}') $q$) like 'This document is sent%');
select test.ok('not even by a direct write', pg_temp.refused($q$ update app.sign_doc set title = 'Other words' where id = pg_temp.v('sales')::uuid $q$) = 'A document that was sent cannot be changed.');
select test.ok('no reminder on the same day', pg_temp.refused($q$ select pg_temp.act('sales', pg_temp.v('sales'), 'remind') $q$) like 'They got an email about this today%');
update app.sign_doc_signer set told_at = told_at - interval '2 days' where doc_id = pg_temp.v('sales')::uuid and place = 1;
select test.eq('the next days: only the one who may be reminded', (select jsonb_array_length(r -> 'mail') || ' ' || (r #>> '{mail,0,to}') from (select pg_temp.act('sales', pg_temp.v('sales'), 'remind') r) x), '1 duo@example.test');
select test.eq('a wrong link gives nothing', app.sign_page(repeat('0', 64)), null::jsonb);
select test.eq('a signer sees their own places, without the others', (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.sign_page(pg_temp.v('una')) -> 'fields') x), 's0,a0');
select test.ok('and no other name or email', app.sign_page(pg_temp.v('una'))::text !~* 'duo');
select test.eq('looking at the link is not reading the PDF', pg_temp.d('sales', 'sign_doc', jsonb_build_object('id', pg_temp.v('sales'))) ->> 'state', 'sent');
select app.sign_page(pg_temp.v('una'), true);
select test.eq('the PDF was shown: opened', pg_temp.d('sales', 'sign_doc', jsonb_build_object('id', pg_temp.v('sales'))) ->> 'state', 'opened');

-- ---------------------------------------------------------------- signing
select test.ok('another file is refused', pg_temp.refused($q$ select pg_temp.sign(pg_temp.v('una'), 'Una First', jsonb_build_object('file_sha256', repeat('c', 64))) $q$) like 'This document has changed%');
select test.ok('no consent, no signature', pg_temp.refused($q$ select pg_temp.sign(pg_temp.v('una'), 'Una First', '{"consent":"true"}') $q$) like 'Tick the box%');
select test.ok('another name is refused', pg_temp.refused($q$ select pg_temp.sign(pg_temp.v('una'), 'Duo Second') $q$) like 'Type your full name%');
select test.eq('a needed place is asked for', pg_temp.refused($q$ select pg_temp.sign(pg_temp.v('una'), 'Una First') $q$), 'Fill in Address.');
select test.ok('a drawn signature needs its file', pg_temp.refused($q$ select pg_temp.sign(pg_temp.v('una'), 'Una First', '{"method":"drawn","drawn_key":"../../x.png"}') $q$) like 'Type your name or draw%');
select test.eq('the first of two signs, with a time nobody can choose', pg_temp.sign(pg_temp.v('una'), ' una  FIRST ', '{"values":{"a0":"12 King St","b1":"44"},"signed_at":"2020-01-01T00:00:00Z"}') ->> 'done', 'false');
select test.ok('the time is now', (select signed_at > now() - interval '1 minute' and signed_at <= clock_timestamp() from app.sign_doc_signature where signer_email = 'una@example.test'));
select test.eq('only their own places are kept', (select answers::text from app.sign_doc_signer where doc_id = pg_temp.v('sales')::uuid and place = 0), '{"a0": "12 King St"}');
select test.eq('it waits for the second', pg_temp.d('sales', 'sign_doc', jsonb_build_object('id', pg_temp.v('sales'))) ->> 'state', 'part');
select test.eq('and no copy is made yet', app.sign_copies_take(5), '[]'::jsonb);
select test.eq('signing twice changes nothing', pg_temp.sign(pg_temp.v('una'), 'Una First') ->> 'repeat', 'true');
select test.ok('a document somebody signed is not opened again', pg_temp.refused($q$ select pg_temp.act('sales', pg_temp.v('sales'), 'reopen') $q$) like 'Somebody has signed it%');
select test.ok('and not withdrawn without a reason', pg_temp.refused($q$ select pg_temp.act('sales', pg_temp.v('sales'), 'withdraw') $q$) like '%Write why%');
select test.eq('the second signs: everyone has', pg_temp.sign(pg_temp.v('duo'), 'Duo Second') ->> 'done', 'true');
select test.eq('the desk gets its To do', (select what from app.fx_sign_log where doc_id = pg_temp.v('sales')::uuid and what like 'todo%'), (select 'todo sales: ' || number || ' is signed: Set up the account' from app.sign_doc where id = pg_temp.v('sales')::uuid));
select test.ok('a signed document is never withdrawn', pg_temp.refused($q$ select pg_temp.act('admin', pg_temp.v('sales'), 'withdraw', '{"note":"the rental was extended"}') $q$) like 'Everyone has signed it%');

-- ---------------------------------------------------------------- the signed copy
create temp table took as select app.sign_copies_take(5) r;
select test.eq('the tick takes it once, with both signatures', (select jsonb_array_length(r) || ' ' || jsonb_array_length(r #> '{0,signers}') || ' ' || jsonb_array_length(app.sign_copies_take(5)) from took), '1 2 0');
select app.sign_copy_failed(pg_temp.v('sales')::uuid, 'storage away');
update app.sign_doc set copy_after = now() where id = pg_temp.v('sales')::uuid;
select test.eq('a failed copy is tried again', app.sign_copies_take(5) #>> '{0,tries}', '2');
select test.ok('the copy is filed once', app.sign_copy_filed(pg_temp.v('sales')::uuid, 'sign/signed/x.pdf', repeat('d', 64)) and not app.sign_copy_filed(pg_temp.v('sales')::uuid, 'sign/signed/y.pdf', repeat('e', 64)));
create temp table filed as select app.sign_notices_take(20) r;
select test.eq('both signers and the sender hear of it', (select string_agg(m ->> 'to', ',') from filed, jsonb_array_elements(r) m), 'una@example.test,duo@example.test,sal-sd@example.test');
select test.eq('each is taken by one run', app.sign_notices_take(20), '[]'::jsonb);
select app.sign_notices_sent(array(select (m ->> 'notice')::bigint from filed, jsonb_array_elements(r) m where m ->> 'to' <> 'duo@example.test'));
update app.sign_doc_notice set try_at = now(), tries = 5 where sent_at is null;
select test.eq('one that did not go out is tried again, alone', (select string_agg(m ->> 'to', ',') from jsonb_array_elements(app.sign_notices_take(20)) m), 'duo@example.test');
select test.ok('and after five tries the desk is told to call', exists (select 1 from app.fx_sign_log where doc_id = pg_temp.v('sales')::uuid and what like 'todo sales: %an email to Duo Second does not go out%'));
select test.eq('their link now opens the signed copy', app.sign_page_file(pg_temp.v('una')) ->> 'key', 'sign/signed/x.pdf');
select test.ok('a signature cannot change', pg_temp.refused($q$ update app.sign_doc_signature set signed_at = now() - interval '9 days' $q$) like 'A signature cannot%' and pg_temp.refused($q$ delete from app.sign_doc_signature $q$) like 'A signature cannot%');
select test.ok('nor a signer', pg_temp.refused($q$ update app.sign_doc_signer set signed_at = now() - interval '9 days' where signed_at is not null $q$) like 'A signature cannot%');
select test.ok('nor the document, nor its filed copy', pg_temp.refused($q$ update app.sign_doc set status = 'withdrawn' where id = pg_temp.v('sales')::uuid $q$) like 'A signed document cannot%' and pg_temp.refused($q$ update app.sign_doc set copy_key = 'x' where id = pg_temp.v('sales')::uuid $q$) like 'A signed document cannot%'
  and pg_temp.refused($q$ delete from app.sign_doc where id = pg_temp.v('sales')::uuid $q$) like 'A signed document cannot%' and pg_temp.refused($q$ truncate app.sign_doc cascade $q$) like '%cannot be changed or deleted.');
select test.eq('the chain of signatures holds', app.sign_docs_chain_watch(), null::bigint);
alter table app.sign_doc_signer disable trigger sign_doc_signer_guard;
update app.sign_doc_signer set answers = '{"a0": "99 Other St"}' where doc_id = pg_temp.v('sales')::uuid and place = 0;
select test.ok('an answer changed behind its back is found', app.sign_docs_chain_watch() is not null);
select test.ok('and an Admin hears of it', exists (select 1 from app.fx_sign_log where what like 'todo admin: %signature record does not match%'));
update app.sign_doc_signer set answers = '{"a0": "12 King St"}' where doc_id = pg_temp.v('sales')::uuid and place = 0;
alter table app.sign_doc_signer enable trigger sign_doc_signer_guard;

-- ---------------------------------------------------------------- a new one for a longer period: the first stands
insert into sd select 'copy', pg_temp.act('sales', pg_temp.v('sales'), 'copy') ->> 'id';
select test.eq('a new draft from a signed one, and the signed one stays signed', (select (select status from app.sign_doc where id = pg_temp.v('copy')::uuid) || ' ' || (select status from app.sign_doc where id = pg_temp.v('sales')::uuid)), 'draft signed');
select test.eq('with the same people and nothing signed', (select count(*) || ' ' || count(signed_at) from app.sign_doc_signer where doc_id = pg_temp.v('copy')::uuid), '2 0');
select pg_temp.send('sales', pg_temp.v('copy'));
select test.eq('sending it leaves the first link and signature alone', (select app.sign_page(pg_temp.v('una')) ->> 'status'), 'signed');

-- ---------------------------------------------------------------- the end of a link, withdrawn, limits
select test.ok('the daily limit of a sender counts every email', pg_temp.refused($q$ select pg_temp.send('sales', pg_temp.ready('sales')) $q$) like 'You reached today''s limit of 6 emails%');
insert into sd values ('late', pg_temp.ready('admin'));
insert into sd select 'late_t', pg_temp.tok(pg_temp.send('admin', pg_temp.v('late')), 0);
update app.sign_doc_signer set link_until = now() - interval '1 minute' where doc_id = pg_temp.v('late')::uuid;
select test.eq('an ended link says so and shows nothing', app.sign_page(pg_temp.v('late_t')), '{"status": "expired"}'::jsonb);
select test.eq('its file neither', app.sign_page_file(pg_temp.v('late_t')), null::jsonb);
select test.ok('and nobody can sign with it', pg_temp.refused($q$ select pg_temp.sign(pg_temp.v('late_t'), 'Una First') $q$) like 'This link does not work%');
select test.eq('staff see it ended', pg_temp.d('admin', 'sign_doc', jsonb_build_object('id', pg_temp.v('late'))) ->> 'state', 'expired');
insert into sd select 'late_n', pg_temp.tok(pg_temp.act('admin', pg_temp.v('late'), 'remind'), 0);
select test.eq('a reminder gives a new link', app.sign_page(pg_temp.v('late_n')) ->> 'status', 'open');
select test.eq('the ended one stays dead', app.sign_page(pg_temp.v('late_t')), null::jsonb);
select pg_temp.sign(pg_temp.v('late_n'), 'Una First');
select pg_temp.act('admin', pg_temp.v('late'), 'withdraw', '{"note":"The price was wrong"}');
create temp table wd as select app.sign_notices_take(20) r;
select test.eq('withdrawn after one signature: that person is told why', (select string_agg((m ->> 'code') || ' ' || (m ->> 'to') || ' ' || (m #>> '{vars,note}'), ',') from wd, jsonb_array_elements(r) m), 'document_withdrawn una@example.test The price was wrong');
select test.eq('its links show nothing', app.sign_page(pg_temp.v('late_n')), null::jsonb);
select test.eq('the signature is kept', (select count(*) from app.sign_doc_signature where doc_id = pg_temp.v('late')::uuid), 1::bigint);
insert into sd values ('wrong', pg_temp.ready('admin'));
select pg_temp.send('admin', pg_temp.v('wrong')); select pg_temp.act('admin', pg_temp.v('wrong'), 'withdraw'); select pg_temp.act('admin', pg_temp.v('wrong'), 'reopen');
select test.ok('withdrawn before anyone signed: it opens again and goes out', (pg_temp.send('admin', pg_temp.v('wrong')) ->> 'ok')::boolean);
select app.sign_doc_untold(array(select id from app.sign_doc_signer where doc_id = pg_temp.v('wrong')::uuid));
select test.ok('an email that did not go out may be sent again at once', (pg_temp.act('admin', pg_temp.v('wrong'), 'remind') ->> 'ok')::boolean);

-- ---------------------------------------------------------------- a deleted account
select pg_temp.save('admin', pg_temp.v('client'), jsonb_build_object('fields', jsonb_build_array(pg_temp.f('s0', 'signature', 0))));
insert into sd select 'cora', pg_temp.tok(pg_temp.send('admin', pg_temp.v('client')), 0);
select app.sign_doc_party_gone('client', '00000000-0000-4000-8000-000000530011');
select test.ok('what they had not signed is withdrawn and forgotten', app.sign_page(pg_temp.v('cora')) is null and not exists (select 1 from app.sign_doc_signer where email = 'cora@example.test'));
select test.eq('its PDFs are due to go', (select jsonb_array_length(x -> 'keys') from jsonb_array_elements(app.sign_files_due()) x where x ->> 'id' = pg_temp.v('client')), 2);
select app.sign_files_gone(array[pg_temp.v('client')::uuid]);
select test.eq('and then have no address', pg_temp.d('admin', 'sign_doc_file', jsonb_build_object('id', pg_temp.v('client'))), null::jsonb);

-- two documents over one upload: neither keeps the other's file
insert into app.fx_signer (id, kind, name, email, desk) values ('00000000-0000-4000-8000-000000530013', 'client', 'Dee Gone', 'dee@example.test', 'sales');
insert into sd values ('g1', pg_temp.ready('admin', '{"signers":[{"name":"Dee Gone","email":"dee@example.test","party_kind":"client","party_id":"00000000-0000-4000-8000-000000530013"}]}'));
select pg_temp.send('admin', pg_temp.v('g1')); select pg_temp.act('admin', pg_temp.v('g1'), 'withdraw'); select pg_temp.act('admin', pg_temp.v('g1'), 'reopen'); select pg_temp.send('admin', pg_temp.v('g1'));
insert into sd select 'g2', pg_temp.act('admin', pg_temp.v('g1'), 'copy') ->> 'id';
-- and one that somebody else signed already
insert into sd values ('g3', pg_temp.ready('admin', '{"signers":[{"name":"Una First","email":"una@example.test"},{"name":"Dee Gone","email":"dee@example.test","party_kind":"client","party_id":"00000000-0000-4000-8000-000000530013"}]}'));
insert into sd select 'g3_t', pg_temp.tok(pg_temp.send('admin', pg_temp.v('g3')), 0);
select pg_temp.sign(pg_temp.v('g3_t'), 'Una First');
select app.sign_doc_party_gone('client', '00000000-0000-4000-8000-000000530013');
select test.eq('the upload and both sent PDFs are due to go, also with a second document over the same upload', (select string_agg(jsonb_array_length(x -> 'keys')::text, ',' order by x ->> 'id' = pg_temp.v('g2')) from jsonb_array_elements(app.sign_files_due()) x where x ->> 'id' in (pg_temp.v('g1'), pg_temp.v('g2'))), '3,1');
select test.ok('nothing new is made from a document whose PDFs are going', pg_temp.refused($q$ select pg_temp.act('admin', pg_temp.v('g1'), 'copy') $q$) like '%this document is closed%' and pg_temp.refused($q$ select pg_temp.act('admin', pg_temp.v('g2'), 'reopen') $q$) like '%this document is closed%');
select test.eq('a document somebody signed is not withdrawn by itself', (select status from app.sign_doc where id = pg_temp.v('g3')::uuid), 'sent');
select test.ok('the desk decides', exists (select 1 from app.fx_sign_log where doc_id = pg_temp.v('g3')::uuid and what like 'todo %deleted their account%'));
select test.ok('their name and email are gone, and nobody can be reminded', not exists (select 1 from app.sign_doc_signer where email = 'dee@example.test') and pg_temp.refused($q$ select pg_temp.act('admin', pg_temp.v('g3'), 'remind') $q$) like 'They got an email%');
select test.ok('a new one from it needs another person', pg_temp.refused($q$ select pg_temp.send('admin', pg_temp.act('admin', pg_temp.v('g3'), 'copy') ->> 'id') $q$) like 'Somebody on the list deleted%');

-- ---------------------------------------------------------------- the roles
set role service_role;
select test.ok('the server reads, and writes only through the functions', pg_temp.refused('select 1 from app.sign_doc_signer') = 'it worked' and pg_temp.refused($q$ update app.sign_doc set title = 'Other' $q$) like 'permission denied%' and pg_temp.refused($q$ insert into app.sign_doc_mail default values $q$) like 'permission denied%');
reset role;
select test.eq('the public roles reach no table', (select count(*) from unnest(array['anon', 'authenticated']) r, unnest(array['app.sign_doc', 'app.sign_doc_signer', 'app.sign_doc_mail', 'app.sign_doc_notice', 'app.sign_doc_signature']) t where has_table_privilege(r, t, 'select, insert, update, delete')), 0::bigint);
select test.eq('and no function', (select count(*) from unnest(array['anon', 'authenticated']) r, pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname like 'sign\_%' and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
