-- 01: the schema of spec 6.2 is there, locked down: RLS on every table with no policy, no table privilege for the
-- server role, migrations recorded.
select test.suite('01 schema');

select test.eq('every table of 6.2 exists',
  (select count(*) from unnest(array['business','service_key','signing_key','staff','staff_recovery_code','role_catalog','membership',
     'session','sso_code','person','person_key','person_link','person_link_suggestion','todo','alert','alert_seen','activity',
     'money_day','count_now','sync_state','audit_log','job_runs','setting','hire_candidate','hire_note',
     'comms_line','phone_thread','phone_thread_match','business_script','comms_event','comms_note','hire_role','comms_text_out']) t
    where to_regclass('hub.' || t) is not null), 33::bigint);
select test.ok('app.rate_limit_hits and app.schema_migrations exist', to_regclass('app.rate_limit_hits') is not null and to_regclass('app.schema_migrations') is not null);
select test.eq('db_schema() is the highest migration', app.db_schema(), 69);
select test.eq('migrations 1 to 69 are recorded', (select string_agg(number::text, ',' order by number) from app.schema_migrations),
  (select string_agg(n::text, ',' order by n) from generate_series(1, 69) n));

select test.eq('row level security is on for every table in hub and app',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('hub','app') and c.relkind = 'r' and not c.relrowsecurity), 0::bigint);
select test.eq('no policy for any role on any table', (select count(*) from pg_policies where schemaname in ('hub','app')), 0::bigint);
select test.eq('hub_app holds no privilege on any table',
  (select count(*) from information_schema.role_table_grants where grantee = 'hub_app' and table_schema in ('hub','app','public')), 0::bigint);
select test.eq('every object in hub and app is owned by hub_owner',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('hub','app') and c.relkind in ('r','S','v') and pg_get_userbyid(c.relowner) <> 'hub_owner'), 0::bigint);
select test.eq('hub_backup can read every table (pg_dump)',
  (select count(*) from pg_tables t where t.schemaname in ('hub','app') and not has_table_privilege('hub_backup', format('%I.%I', t.schemaname, t.tablename), 'select')), 0::bigint);

-- the server role, by itself
set role hub_app;
select test.eq('hub_app cannot read staff directly', test.visible('select * from hub.staff'), -1::bigint);
select test.eq('hub_app cannot read the audit log directly', test.visible('select * from hub.audit_log'), -1::bigint);
select test.throws('hub_app cannot create a table', 'create table app.x ()', 'permission denied');
select test.throws('hub_app cannot create a table in public', 'create table public.x ()', 'permission denied');
reset role;

select test.eq('every foreign key column has an index (join paths, 3.4)',
  (select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'hub' and c.contype = 'f'
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (string_to_array(i.indkey::text, ' ')::int2[])[1:array_length(c.conkey, 1)] = c.conkey)), 0::bigint);
select test.eq('the shared line is there from the migrations, with the number of REQ-018 (0061)', (select string_agg(id || ' ' || e164, ',') from hub.comms_line), 'main +16475753377');
