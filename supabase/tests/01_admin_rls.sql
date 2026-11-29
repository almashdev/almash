-- RLS tests for 016_admin_users.sql. Each block raises on failure.
\set ON_ERROR_STOP 1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@example.test'),
  ('00000000-0000-0000-0000-0000000000b2', 'user@example.test');
insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000a1');
-- The signup trigger (015) may have added contacts for these users: start clean.
delete from public.contacts;

begin;
set local role service_role;
insert into public.contacts (id, source, email, name)
  values ('00000000-0000-0000-0000-00000000c0c0', 'zillions', 'lead@example.test', 'Test Lead');
commit;

-- 1. anon sees no contacts or Admins, and cannot add an Admin.
do $$ declare n int; begin
  set local role anon;
  select count(*) into n from public.contacts;
  if n <> 0 then raise exception 'FAIL anon sees % contacts', n; end if;
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL anon made itself an admin';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 2. a signed-in user who is not an Admin sees and changes nothing.
do $$ declare n int; begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  if public.is_admin() then raise exception 'FAIL non-admin is_admin() true'; end if;
  select count(*) into n from public.contacts;
  if n <> 0 then raise exception 'FAIL non-admin sees % contacts', n; end if;
  select count(*) into n from public.admin_users;
  if n <> 0 then raise exception 'FAIL non-admin sees % admin rows', n; end if;
  update public.contacts set notes = 'x';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL non-admin updated % contacts', n; end if;
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL non-admin made itself an admin';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.goals (goal_type, title, target_value) values ('revenue', 'x', 1);
    raise exception 'FAIL non-admin added a goal';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 3. an Admin reads and works the CRM rows.
do $$ declare n int; begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  if not public.is_admin() then raise exception 'FAIL admin is_admin() false'; end if;
  select count(*) into n from public.contacts;
  if n <> 1 then raise exception 'FAIL admin sees % contacts, expected 1', n; end if;
  update public.contacts set notes = 'called' where id = '00000000-0000-0000-0000-00000000c0c0';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL admin updated % contacts, expected 1', n; end if;
  insert into public.goals (goal_type, title, target_value) values ('revenue', 'Test goal', 1);
  perform 1 from public.email_log, public.email_templates, public.blog_posts, public.tools,
    public.scrape_leads, public.calendar_events, public.financial_records limit 1;
  begin
    insert into public.admin_users (user_id) values ('00000000-0000-0000-0000-0000000000b2');
    raise exception 'FAIL admin added an admin from the browser role';
  exception when insufficient_privilege then null; end;
  reset role;
end $$;

-- 4. every table in public has RLS on.
do $$ declare t text; begin
  select string_agg(relname, ', ') into t from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
   where ns.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if t is not null then raise exception 'FAIL tables without RLS: %', t; end if;
end $$;

select 'PASS admin rls: 4 groups' as result;
