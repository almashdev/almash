-- 01: row-level security on every table, nothing for browser roles, the server role works through functions only.
select test.suite('01 rls');
select test.eq('every table in app has row-level security on',
  (select string_agg(c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'app' and c.relkind = 'r' and not c.relrowsecurity), null);
select test.eq('no table or view grants anything to anon, authenticated or PUBLIC',
  (select count(*) from information_schema.role_table_grants where table_schema in ('app', 'internal_api') and grantee in ('anon', 'authenticated', 'PUBLIC')), 0::bigint);
select test.eq('no policy lets a browser role in',
  (select count(*) from pg_policies where schemaname = 'app' and roles && array['anon', 'authenticated', 'public']::name[]), 0::bigint);
select test.eq('the server role cannot read a table directly: enquiries',
  (select has_table_privilege('alm_app', 'app.lead', 'select') or has_table_privilege('alm_app', 'app.setting', 'select') or has_table_privilege('alm_app', 'app.staff', 'select') or has_table_privilege('alm_app', 'app.notification_outbox', 'select')), false);
select test.eq('the server role cannot read the internal_api views directly', has_schema_privilege('alm_app', 'internal_api', 'usage'), false);
select test.eq('every foreign key column has an index',
  (select string_agg(c.conrelid::regclass || '.' || a.attname, ', ' order by 1) from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'app'::regnamespace
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])), null);
