-- What a brand writes before claim.sql.tmpl, over a small shop table of its own.
set local check_function_bodies = off;   -- its functions read the ones of claim.sql.tmpl, and the other way round
create table app.fx_shop (id uuid primary key default gen_random_uuid(), name text not null, slug text unique not null, place text, website text, site_ok boolean not null default true, site_moved boolean not null default false, published_email text, published_url text, email_sure text,
  owner_id uuid, gone boolean not null default false, invite_hash text, invite_email text, phone text, about text);
create table app.fx_account (id uuid primary key default gen_random_uuid(), email text unique not null, password_hash text);
create table app.fx_todo (claim_id uuid primary key, title text, body text);
create table app.fx_quiet (email text primary key);
create table app.fx_opt (key text primary key, value text);
insert into app.fx_opt values ('on', 'true'), ('days', '2,5,10'), ('end_days', '30'), ('link_days', '2'), ('team_link_days', '7');
alter table app.fx_shop enable row level security; alter table app.fx_account enable row level security; alter table app.fx_todo enable row level security; alter table app.fx_quiet enable row level security; alter table app.fx_opt enable row level security;
create function app.fx_moved() returns trigger language plpgsql set search_path = app, pg_temp as $$ begin if app.biz_claim_moved(old.website, new.website) then new.site_moved := true; end if; return new; end $$;
revoke all on function app.fx_moved() from public, anon, authenticated;
create trigger fx_moved before update of website on app.fx_shop for each row execute function app.fx_moved();
create type app.biz_claim_biz as (id uuid, name text, slug text, place text, website text, site_ok boolean, site_moved boolean, site_own boolean, published_email text, published_url text, published_sure boolean, state text);
create function app.biz_claim_biz(p_id uuid) returns app.biz_claim_biz language sql stable security definer set search_path = app, pg_temp as $$
  select row(s.id, s.name, s.slug, s.place, s.website, s.site_ok, s.site_moved, not exists (select 1 from app.fx_shop o where o.id <> s.id and app.biz_claim_host(o.website) = app.biz_claim_host(s.website)),
    s.published_email, s.published_url, s.email_sure = s.published_email, case when s.gone then 'gone' when s.owner_id is not null then 'claimed' else 'open' end)::app.biz_claim_biz from app.fx_shop s where s.id = p_id $$;
create function app.biz_claim_id(p_slug text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$ select id from app.fx_shop where slug = p_slug $$;
create function app.biz_claim_opt(p_key text) returns text language sql stable security definer set search_path = app, pg_temp as $$ select value from app.fx_opt where key = p_key $$;
create function app.biz_claim_prefill(p_business uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select jsonb_build_object('business', name, 'phone', phone, 'about', about) from app.fx_shop where id = p_business $$;
create function app.biz_claim_password(p_email text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select not exists (select 1 from app.fx_account where email = p_email and password_hash is not null) $$;
create function app.biz_claim_quiet(p_email text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select exists (select 1 from app.fx_quiet where email = p_email) $$;
create function app.biz_claim_todo(p_claim uuid, p_title text, p_text text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin delete from app.fx_todo where claim_id = p_claim; if p_title is not null then insert into app.fx_todo values (p_claim, p_title, p_text); end if; end $$;
create function app.biz_claim_old_link(p_token text, p_use boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.fx_shop;
begin
  select * into s from app.fx_shop where invite_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if s.id is null then return null; end if;
  if p_use then update app.fx_shop set invite_hash = null where id = s.id; end if;
  return jsonb_build_object('business_id', s.id, 'email', s.invite_email, 'proof', 'invite');
end $$;
create function app.biz_claim_attach(p_claim uuid) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.biz_claim; s app.fx_shop; v uuid;
begin
  select * into c from app.biz_claim where id = p_claim; select * into s from app.fx_shop where id = c.business_id;
  insert into app.fx_account (email, password_hash) values (c.email, c.password_hash) on conflict (email) do update set password_hash = coalesce(app.fx_account.password_hash, excluded.password_hash) returning id into v;
  update app.fx_shop set owner_id = v, name = c.details ->> 'business', about = c.details ->> 'about' where id = s.id;
  return jsonb_build_object('account_id', v, 'before', jsonb_build_object('name', s.name, 'about', s.about));
end $$;
create function app.biz_claim_detach(p_claim uuid, p_wrong boolean) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.biz_claim;
begin
  select * into c from app.biz_claim where id = p_claim;
  if c.status = 'done' then update app.fx_shop set owner_id = null, name = c.before ->> 'name', about = c.before ->> 'about' where id = c.business_id; end if;
  return jsonb_build_object('pages', case when c.status = 'done' then 1 else 0 end, 'wrong', p_wrong);
end $$;
grant select on app.fx_shop, app.fx_account, app.fx_todo, app.fx_quiet, app.fx_opt to service_role;
