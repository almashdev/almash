-- 0031 a business's feed is read in the contract's words (REQ-024, REQ-018).
-- The v1 contract (kit src/internal/schemas.ts) sends a To do's priority as a word: high, normal or low. app.sync_changes (0005) cast it to a number,
-- so one open To do stopped the whole feed (To dos, alerts, activity, counts) of every business but almash, which sends numbers.
-- An alert's severity came in the businesses' words too (high, normal, low, digest) and was filed as info, an urgent one included.
-- docs/changes/hub-0031.md. Test: hub/db/tests/05_portal.sql.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1 is urgent, 2 is normal, 3 can wait. A number stays as it is; a word nobody agreed on is normal, so it never stops the feed.
create function app._feed_priority(p text) returns smallint language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when lower(p) in ('high', 'urgent', '1', '0') then 1 when lower(p) = 'low' or p ~ '^[3-9]$' then 3 else 2 end::smallint;
$$;
create function app._feed_severity(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when lower(p) in ('high', 'urgent', 'critical') then 'urgent' when lower(p) in ('warn', 'warning', 'normal') then 'warn' else 'info' end;
$$;
revoke all on function app._feed_priority(text), app._feed_severity(text) from public;

select pg_temp.patch_fn('app.sync_changes(text,jsonb,text)'::regprocedure,
  $o$least(3, greatest(1, coalesce((r ->> 'priority')::int, 2)))$o$, $n$app._feed_priority(r ->> 'priority')$n$);
select pg_temp.patch_fn('app.sync_changes(text,jsonb,text)'::regprocedure,
  $o$case when r ->> 'severity' in ('info','warn','urgent') then r ->> 'severity' else 'info' end$o$, $n$app._feed_severity(r ->> 'severity')$n$);
-- a count sent with decimals is rounded, never a reason to stop
select pg_temp.patch_fn('app.sync_changes(text,jsonb,text)'::regprocedure, $o$(v #>> '{}')::bigint$o$, $n$round((v #>> '{}')::numeric)::bigint$n$);
