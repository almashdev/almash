-- 0013: roles published by a business outside the hub (PiggyBank, careers contract 2026-11-13).
-- PiggyBank is a separate company: it publishes its own open roles at https://piggybank.cards/careers/feed.json in the
-- same shape as /api/careers/roles. almash.ca copies that list (public facts only) so its careers page and its feed show
-- every role. Its Apply button goes to the apply_url PiggyBank gives, which must be https on PiggyBank's or Almash's own
-- domain. No applicant data is kept here.

create table app.careers_outside_role (
  source     text not null check (source in ('piggybank')),
  id         text not null check (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  data       jsonb not null,
  synced_at  timestamptz not null default now(),
  primary key (source, id)
);
alter table app.careers_outside_role enable row level security;
revoke all on app.careers_outside_role from public, anon, authenticated;

create table app.careers_outside_sync (
  source      text primary key check (source in ('piggybank')),
  last_ok_at  timestamptz,
  last_try_at timestamptz,
  last_error  text
);
insert into app.careers_outside_sync (source) values ('piggybank');
alter table app.careers_outside_sync enable row level security;
revoke all on app.careers_outside_sync from public, anon, authenticated;

-- Whole-list replace for one source. A role that fails a check is skipped (the rest still land); a feed that is not a
-- list is refused and the copy stays as it was. Text is trimmed and capped; business is always the source.
create function app.careers_outside_apply(p_source text, p_roles jsonb) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare r jsonb; n integer := 0; v_url text; v_host text; v_ids text[] := '{}';
begin
  if p_source is distinct from 'piggybank' then raise exception 'That source is not known.' using errcode = '22023'; end if;
  if jsonb_typeof(p_roles) is distinct from 'array' then
    raise exception 'The roles feed must be a list.' using errcode = '22023';
  end if;
  for r in select * from jsonb_array_elements(p_roles) limit 100 loop
    continue when jsonb_typeof(r) <> 'object';
    continue when coalesce(r->>'id', '') !~ '^[a-z0-9][a-z0-9-]{1,60}$' or r->>'id' = any (v_ids);
    continue when length(trim(coalesce(r->>'title', ''))) not between 2 and 120;
    v_url := trim(coalesce(r->>'apply_url', ''));
    v_host := lower(substring(v_url from '^https://([^/:?#@]+)(?:[/?#]|$)'));
    continue when v_host is null or length(v_url) > 300
      or not (v_host in ('piggybank.cards', 'almash.ca') or v_host like '%.piggybank.cards' or v_host like '%.almash.ca');
    insert into app.careers_outside_role as c (source, id, data) values (p_source, r->>'id', jsonb_build_object(
        'id', r->>'id', 'title', left(trim(r->>'title'), 120), 'business', p_source, 'type', nullif(left(trim(coalesce(r->>'type', '')), 60), ''),
        'location', nullif(left(trim(coalesce(r->>'location', '')), 120), ''), 'summary', left(trim(coalesce(r->>'summary', '')), 600), 'apply_url', v_url))
    on conflict (source, id) do update set data = excluded.data, synced_at = now();
    v_ids := v_ids || (r->>'id');
    n := n + 1;
  end loop;
  delete from app.careers_outside_role where source = p_source and id <> all (v_ids);
  update app.careers_outside_sync set last_ok_at = now(), last_try_at = now(), last_error = null where source = p_source;
  return n;
end $$;

create function app.careers_outside_failed(p_source text, p_error text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.careers_outside_sync set last_try_at = now(), last_error = left(p_error, 200) where source = p_source $$;

-- careers_roles() gains the outside list (same keys as before plus 'outside').
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.careers_roles()'::regprocedure,
  $o$    'as_of', (select last_ok_at from app.careers_sync where id))$o$,
  $n$    'outside', coalesce((select jsonb_agg(o.data order by o.source, o.data->>'title', o.id) from app.careers_outside_role o), '[]'::jsonb),
    'as_of', (select last_ok_at from app.careers_sync where id))$n$);

revoke all on function app.careers_outside_apply(text, jsonb), app.careers_outside_failed(text, text) from public, anon, authenticated;
grant execute on function app.careers_outside_apply(text, jsonb), app.careers_outside_failed(text, text) to service_role;
update app.schema_marker set version = 13, applied_at = now();
