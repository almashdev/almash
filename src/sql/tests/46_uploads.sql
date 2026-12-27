-- kit uploads: one key stores once; a failed or stopped try can start again; one person's keys never answer another's.
select test.suite('kit uploads');
create function pg_temp.k(n int) returns uuid language sql as $$ select ('00000000-0000-4000-8000-00000000f0' || lpad(n::text, 2, '0'))::uuid $$;
select test.eq('the first try is new', app.upload_claim('u-1', 'photo', pg_temp.k(1))::text, '{"try": 1, "state": "new"}');
select test.eq('a second try meanwhile waits', app.upload_claim('u-1', 'photo', pg_temp.k(1))::text, '{"state": "busy"}');
select test.eq('the answer is kept', app.upload_done('u-1', 'photo', pg_temp.k(1), '{"path": "a"}')::text, '{"path": "a"}');
select test.eq('a retry gets the first answer', app.upload_claim('u-1', 'photo', pg_temp.k(1))::text, '{"state": "done", "answer": {"path": "a"}}');
select test.eq('a later answer never replaces it', app.upload_done('u-1', 'photo', pg_temp.k(1), '{"path": "b"}')::text, '{"path": "a"}');
select test.eq('another person with the same key starts new', app.upload_claim('u-2', 'photo', pg_temp.k(1)) ->> 'state', 'new');
select test.eq('another place with the same key starts new', app.upload_claim('u-1', 'receipt', pg_temp.k(1)) ->> 'state', 'new');
select app.upload_claim('u-1', 'photo', pg_temp.k(2)), app.upload_release('u-1', 'photo', pg_temp.k(2), 1);
select test.eq('a failed try lets go of the key', app.upload_claim('u-1', 'photo', pg_temp.k(2)) ->> 'state', 'new');
update app.upload_receipt set claimed_at = now() - interval '6 minutes' where owner = 'u-1' and key = pg_temp.k(2);
select test.eq('a try the server dropped is taken over', app.upload_claim('u-1', 'photo', pg_temp.k(2))::text, '{"try": 2, "state": "new"}');
select app.upload_release('u-1', 'photo', pg_temp.k(2), 1);
select test.eq('the old try cannot let go of the new one', app.upload_claim('u-1', 'photo', pg_temp.k(2)) ->> 'state', 'busy');
select app.upload_release('u-1', 'photo', pg_temp.k(1), 1);
select test.eq('a finished one is never let go', app.upload_claim('u-1', 'photo', pg_temp.k(1)) ->> 'state', 'done');
update app.upload_receipt set created_at = now() - interval '8 days' where owner = 'u-1' and key = pg_temp.k(1) and place = 'photo';
select test.eq('kept for longer than a device keeps the file', app.upload_claim('u-1', 'photo', pg_temp.k(1)) ->> 'state', 'done');
update app.upload_receipt set created_at = now() - interval '15 days' where owner = 'u-1' and key = pg_temp.k(1) and place = 'photo';
select app.upload_claim('u-3', 'photo', pg_temp.k(3));
select test.eq('gone after two weeks', (select count(*) from app.upload_receipt where created_at < now() - interval '14 days'), 0::bigint);
do $$ begin
  perform app.upload_claim('someone@example.test', 'photo', pg_temp.k(4));
  perform test.ok('an email address is refused as the owner', false);
exception when check_violation then perform test.ok('an email address is refused as the owner', true); end $$;
select test.eq('row level security is on', (select relrowsecurity from pg_class where oid = 'app.upload_receipt'::regclass), true);
select test.eq('the server writes through the functions only', (select bool_or(has_table_privilege('service_role', 'app.upload_receipt', p)) from unnest(array['insert', 'update', 'delete']) p), false);
select test.eq('no browser role reads the table or calls the functions', (select bool_or(has_table_privilege(x, 'app.upload_receipt', 'select')) from unnest(array['anon', 'authenticated']) x)
  or (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x, unnest(array['app.upload_claim(text,text,uuid)', 'app.upload_done(text,text,uuid,jsonb)', 'app.upload_release(text,text,uuid,int)']) f), false);
delete from app.upload_receipt where owner like 'u-%';
