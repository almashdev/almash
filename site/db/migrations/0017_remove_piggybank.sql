-- 0017: PiggyBank is never mentioned on the Almash public site (owner rule, November 2026).
-- Removes the piggybank business row (0007) and the careers outside-feed (0013: source, sync row, check constraints,
-- apply/failed functions, the 'outside' key of careers_roles). Rows that pointed at the brand are detached first
-- (nullable references set to null, required ones deleted), so the delete cannot fail on a foreign key.

do $$
declare c record; n integer;
begin
  for c in
    select con.conrelid::regclass as tbl, a.attname as col, a.attnotnull as req
      from pg_constraint con
      join pg_attribute a on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
     where con.contype = 'f' and con.confrelid = 'app.brand'::regclass and array_length(con.conkey, 1) = 1
  loop
    if c.req then
      execute format('delete from %s where %I = %L', c.tbl, c.col, 'piggybank');
    else
      execute format('update %s set %I = null where %I = %L', c.tbl, c.col, c.col, 'piggybank');
    end if;
  end loop;
  delete from app.brand where id = 'piggybank';
  get diagnostics n = row_count;
end $$;

-- careers_roles() loses the outside list.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.careers_roles()'::regprocedure,
  $o$    'outside', coalesce((select jsonb_agg(o.data order by o.source, o.data->>'title', o.id) from app.careers_outside_role o), '[]'::jsonb),
$o$, '');

drop function app.careers_outside_apply(text, jsonb);
drop function app.careers_outside_failed(text, text);
drop table app.careers_outside_role;
drop table app.careers_outside_sync;

update app.schema_marker set version = 17, applied_at = now();
