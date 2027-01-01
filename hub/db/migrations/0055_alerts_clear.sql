-- 0055_alerts_clear: the time in an alert reads "January 2, 2:05 pm" (REQ-156). See docs/changes/hub-0055.md.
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

select pg_temp.patch_fn('app.tick_ran(jsonb)'::regprocedure, $o$'Mon DD, HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
select pg_temp.patch_fn('app.reply_late_watch()'::regprocedure, $o$'Mon DD, HH24:MI'$o$, $n$'FMMonth FMDD, FMHH12:MI am'$n$);
