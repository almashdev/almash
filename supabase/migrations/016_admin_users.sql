-- ============================================================
-- 016_admin_users.sql
-- Admin sign-in (Supabase Auth plus admin_users), REQ "Admin sign-in cannot be forged".
-- The Admin portal reads and writes with the signed-in Admin's own client, so
-- these policies are what give an Admin the CRM rows. Bots with the
-- X-Admin-Key header and the site's server keep using the service role.
-- ============================================================

-- Admin users and the is_admin() check. Copied from the tokenrocket.ca build
-- (supabase/migrations/001_leads_admin_email.sql). The same definition is in
-- the other Almash builds, so it is safe to run on a shared database.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- True when the signed-in user is an Admin. Security definer so the
-- policies can read admin_users without granting it more widely.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.admin_users enable row level security;
-- Supabase grants the browser roles everything on public tables by default.
-- A user may only see their own row; nobody but the service role writes it.
revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
grant all on public.admin_users to service_role;

drop policy if exists admin_users_self_select on public.admin_users;
create policy admin_users_self_select on public.admin_users
  for select to authenticated using (user_id = auth.uid());


-- Fix for 015: a user created with no 'source' in its metadata (for example
-- an Admin added in Supabase, Authentication > Users > Add user) made the
-- signup trigger insert a null source, so creating the user failed.
create or replace function public.handle_auth_signup_to_contacts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source brand_source;
  v_source_raw text;
  v_name text;
begin
  -- Determine source from signup metadata, fallback to 'zillions'
  v_source_raw := lower(trim(new.raw_user_meta_data->>'source'));
  begin
    v_source := v_source_raw::brand_source;
  exception when invalid_text_representation then
    v_source := 'zillions';
  end;
  -- No source in the metadata casts to null without an error: default it too.
  v_source := coalesce(v_source, 'zillions');

  -- Use full_name from metadata if provided
  v_name := trim(new.raw_user_meta_data->>'full_name');
  if v_name = '' then
    v_name := null;
  end if;

  -- Insert into contacts, skip if this email+source already exists
  insert into public.contacts (source, status, name, email, form_data)
  values (
    v_source,
    'new',
    v_name,
    new.email,
    jsonb_build_object(
      'signup_method', 'supabase_auth',
      'auth_user_id',  new.id::text,
      'provider',      new.raw_app_meta_data->>'provider'
    )
  )
  on conflict do nothing;

  return new;
end;
$$;

-- Admins: full access to the CRM tables the Admin portal uses.
drop policy if exists contacts_admin_all on public.contacts;
create policy contacts_admin_all on public.contacts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists email_log_admin_all on public.email_log;
create policy email_log_admin_all on public.email_log
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists email_templates_admin_all on public.email_templates;
create policy email_templates_admin_all on public.email_templates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists blog_posts_admin_all on public.blog_posts;
create policy blog_posts_admin_all on public.blog_posts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists tools_admin_all on public.tools;
create policy tools_admin_all on public.tools
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists goals_admin_all on public.goals;
create policy goals_admin_all on public.goals
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists scrape_leads_admin_all on public.scrape_leads;
create policy scrape_leads_admin_all on public.scrape_leads
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists calendar_events_admin_all on public.calendar_events;
create policy calendar_events_admin_all on public.calendar_events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists financial_records_admin_all on public.financial_records;
create policy financial_records_admin_all on public.financial_records
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
