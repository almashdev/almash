-- 0027 IndexNow for almash.ca (REQ-109 gap 2b): Bing and the engines that share the protocol hear about a new or changed
-- page the same day. One row per page already announced, with the date it was announced for; the tick compares the
-- sitemap with it. The key is public by design (served at /indexnow.txt) and made here, so there is no owner step.

create table app.indexnow_page (
  path     text primary key check (path ~ '^/[^ ]*$' and length(path) <= 500),
  lastmod  timestamptz,
  sent_at  timestamptz not null default now()
);
create table app.indexnow_site (
  id   boolean primary key default true check (id),
  key  text not null default encode(sha256(gen_random_uuid()::text::bytea), 'hex') check (key ~ '^[a-zA-Z0-9-]{8,128}$')
);
insert into app.indexnow_site default values;
alter table app.indexnow_page enable row level security;
alter table app.indexnow_site enable row level security;
revoke all on app.indexnow_page, app.indexnow_site from public, anon, authenticated;

create function app.indexnow_key() returns text language sql stable security definer set search_path = app, pg_temp as $$ select key from app.indexnow_site where id $$;

-- p is [{path, lastmod}]: the sitemap's pages. The answer is the ones not announced yet, or changed since.
create function app.indexnow_due(p jsonb) returns text[] language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(array_agg(x.path order by x.path), '{}') from jsonb_to_recordset(p) as x(path text, lastmod timestamptz)
    left join app.indexnow_page s using (path)
   where s.path is null or (x.lastmod is not null and x.lastmod is distinct from s.lastmod) $$;

create function app.indexnow_sent(p jsonb, p_paths text[]) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.indexnow_page as s (path, lastmod, sent_at)
  select x.path, x.lastmod, now() from jsonb_to_recordset(p) as x(path text, lastmod timestamptz) where x.path = any (p_paths)
  on conflict (path) do update set lastmod = excluded.lastmod, sent_at = excluded.sent_at $$;

revoke all on function app.indexnow_key(), app.indexnow_due(jsonb), app.indexnow_sent(jsonb, text[]) from public, anon, authenticated;
grant execute on function app.indexnow_key(), app.indexnow_due(jsonb), app.indexnow_sent(jsonb, text[]) to service_role;

update app.schema_marker set version = 27, applied_at = now();
