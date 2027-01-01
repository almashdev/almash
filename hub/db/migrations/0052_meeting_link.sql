-- 0052 (REQ-149): an Admin can save the outside call link of the staff meeting. 0017 checked it with a pattern that repeats
-- up to 300 times; PostgreSQL allows 255 and refuses the pattern when the line runs, so every save with a link failed
-- with "Something went wrong". Found by the nightly simulation. Kit check-migrations refuses such a pattern from now on.
-- docs/changes/hub-0052.md. Test: hub/db/tests/19_staff_meeting_calls.sql.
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
select pg_temp.patch_fn('app.meeting_save(uuid,jsonb)'::regprocedure,
  $o$v ->> 'fallback_url' !~ '^https://[^[:space:]]{4,300}$' then$o$,
  $n$(v ->> 'fallback_url' !~ '^https://[^[:space:]]{4,}$' or length(v ->> 'fallback_url') > 300) then$n$);
