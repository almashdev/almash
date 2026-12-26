-- 0035: a setting is checked before it is saved. Until now "-4" emails a day, a reply address that is no address and a
-- hub address without https were all stored without a word.
create function app.setting_problem(p_key text, p_value jsonb) returns text language sql immutable set search_path = app, pg_temp as $$
  select case
    when jsonb_typeof(p_value) = 'number' and ((p_value #>> '{}')::numeric < 0 or (p_value #>> '{}')::numeric > 1000000 or (p_value #>> '{}')::numeric % 1 <> 0)
      then 'Enter a whole number from 0 to 1,000,000.'
    when p_key in ('contact_email', 'email_reply_to') and p_value #>> '{}' <> '' and p_value #>> '{}' !~ '^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$'
      then 'Enter an email address, such as hello@almash.ca, or leave it empty.'
    when p_key = 'email_from' and p_value #>> '{}' !~ '^([^<>]+ )?<?[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+>?$'
      then 'Enter a sender, such as Almash <no-reply@almash.ca>.'
    when p_key = 'enquiry_notify' and exists (select 1 from jsonb_array_elements_text(p_value) e where e !~ '^[^\s@<>,]+@[^\s@<>,]+\.[^\s@<>,]+$')
      then 'One of these is not an email address. Put a comma between two addresses.'
    when p_key = 'relay_origins' and exists (select 1 from jsonb_array_elements_text(p_value) e where e !~ '^https://[a-z0-9.\-]+$')
      then 'Enter each site as https://example.ca, with a comma between two sites.'
    when p_key = 'hub_public_url' and p_value #>> '{}' !~ '^https://[a-z0-9.\-]+$'
      then 'Enter the address of the hub, such as https://hub.almash.ca.'
    when p_key = 'contact_phone' and p_value #>> '{}' <> '' and length(regexp_replace(p_value #>> '{}', '\D', '', 'g')) not between 10 and 15
      then 'Enter a phone number with its area code, or leave it empty.'
    when p_key = 'search_scope' and p_value #>> '{}' not in ('core', 'full') then 'Choose core or full.'
    when p_key = 'company_name' and btrim(p_value #>> '{}') = '' then 'Enter the company name.'
  end
$$;
revoke all on function app.setting_problem(text, jsonb) from public, anon, authenticated;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.setting_save(jsonb, uuid)'::regprocedure, 'declare v_old jsonb;', 'declare v_old jsonb; v_problem text;');
select pg_temp.patch_fn('app.setting_save(jsonb, uuid)'::regprocedure,
  $o$  update app.setting set value = p->'value',$o$,
  $n$  v_problem := app.setting_problem(p->>'key', p->'value');
  if v_problem is not null then raise exception '%', v_problem using errcode = '22023'; end if;
  update app.setting set value = p->'value',$n$);
update app.schema_marker set version = 35, applied_at = now();
