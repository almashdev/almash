-- 0012 business cards and staff notification choices (CarmaCars R48 port).
--   1. hub.business_card: one card per brand on the owner's Cards page. A business on the hub contract answers a signed
--      GET /internal/v1/summary; a brand outside the contract (PiggyBank, CarmaCars) answers a read-only bearer key whose
--      value is stored sealed (HUB_KEY_ENC, bound to the brand) and never shown again. CarmaCars' key is an owner step.
--   2. hub.notify_pref: each staff member chooses their morning and end-of-day digests. Sign-in codes and account mail are
--      locked (always sent). Digest times stay Toronto time.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table hub.business_card (
  slug        text primary key check (slug ~ '^[a-z]{3,12}$'),
  name        text not null check (length(name) between 2 and 80),
  mode        text not null default 'contract' check (mode in ('contract', 'bearer')),
  summary_url    text check (summary_url is null or summary_url ~ '^https://[a-z0-9.-]+(:[0-9]+)?/[A-Za-z0-9/_.-]{1,120}$'),
  secret_enc  bytea,
  key_set_at  timestamptz,
  sort        int not null default 100,
  check (mode = 'contract' or summary_url is not null or secret_enc is null)
);
insert into hub.business_card (slug, name, mode, summary_url, sort) values
  ('piggybank', 'PiggyBank', 'bearer', 'https://piggybank.cards/internal/v1/summary', 10),
  ('tokenrocket', 'TokenRocket', 'contract', null, 20),
  ('carmacars', 'CarmaCars', 'bearer', null, 30)
on conflict (slug) do nothing;

-- the owner's list: every card row, with whether its key is set (never the key)
create function app.card_list(p_actor uuid) returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  return coalesce((select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name, 'mode', c.mode, 'summary_url', c.summary_url, 'has_key', c.secret_enc is not null, 'key_set_at', c.key_set_at) order by c.sort, c.slug)
                     from hub.business_card c), '[]');
end $$;
-- what the page's fetch needs: the sealed key and the address (server role only)
create function app.card_key(p_slug text) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('mode', c.mode, 'summary_url', c.summary_url, 'secret_enc', encode(c.secret_enc, 'base64')) from hub.business_card c where c.slug = p_slug $$;
create function app.card_save(p_actor uuid, p_slug text, p_name text, p_mode text, p_url text, p_secret bytea) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor);
  insert into hub.business_card (slug, name, mode, summary_url, secret_enc, key_set_at) values (p_slug, p_name, p_mode, nullif(p_url, ''), p_secret, case when p_secret is not null then now() end)
    on conflict (slug) do update set name = excluded.name, mode = excluded.mode, summary_url = excluded.summary_url,
      secret_enc = coalesce(excluded.secret_enc, hub.business_card.secret_enc), key_set_at = case when excluded.secret_enc is not null then now() else hub.business_card.key_set_at end;
end $$;

create table hub.notify_pref (
  staff_id       uuid primary key references hub.staff on delete cascade,
  digest_morning boolean not null default true,
  digest_eod     boolean not null default true,
  updated_at     timestamptz not null default now()
);
create function app.notify_get(p_actor uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object(
    'digest_morning', coalesce((select digest_morning from hub.notify_pref where staff_id = p_actor), true),
    'digest_eod', coalesce((select digest_eod from hub.notify_pref where staff_id = p_actor), true),
    'locked', jsonb_build_array('Sign-in codes and recovery', 'Account and security mail'),
    'times', jsonb_build_object('morning', (select value ->> 'at' from hub.setting where key = 'digest.morning'), 'eod', (select value ->> 'at' from hub.setting where key = 'digest.eod'), 'zone', 'America/Toronto')) $$;
create function app.notify_set(p_actor uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not exists (select 1 from hub.staff where id = p_actor and status = 'active') then raise exception 'You do not have access.' using errcode = '42501'; end if;
  insert into hub.notify_pref (staff_id, digest_morning, digest_eod, updated_at)
    values (p_actor, coalesce((p ->> 'digest_morning')::boolean, false), coalesce((p ->> 'digest_eod')::boolean, false), now())
    on conflict (staff_id) do update set digest_morning = excluded.digest_morning, digest_eod = excluded.digest_eod, updated_at = now();
  return app.notify_get(p_actor);
end $$;
select pg_temp.patch_fn('app.digest_due(text, timestamptz)'::regprocedure,
  $o$       and not exists (select 1 from hub.email_outbox o where$o$,
  $n$       and coalesce((select case p_kind when 'morning' then np.digest_morning else np.digest_eod end from hub.notify_pref np where np.staff_id = s.id), true)
       and not exists (select 1 from hub.email_outbox o where$n$);

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
