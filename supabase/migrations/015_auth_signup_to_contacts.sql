-- ============================================================
-- 015_auth_signup_to_contacts.sql
-- Auto-add Supabase auth signups to the CRM contacts table.
-- Fires on every new row in auth.users (any almash brand portal).
-- Source is read from raw_user_meta_data->>'source'; defaults to
-- 'zillions' when not provided or not a recognised brand.
-- Duplicates (same email + source) are silently ignored.
-- ============================================================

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

-- Unique constraint to prevent duplicate email+source contacts from signups
-- (safe to run on a fresh contacts table; existing rows with dupes are unaffected)
create unique index if not exists idx_contacts_email_source_unique
  on public.contacts (email, source);

-- Attach trigger to auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_auth_signup_to_contacts();
