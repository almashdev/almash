-- 0056_alert_words: the alert on the agents' monthly credit writes its money and its date as a person would (REQ-156).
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

select pg_temp.patch_fn('app.agent_op(text,text,jsonb)'::regprocedure, $o$then a ->> 'spent' else '?' end$o$, $n$then to_char((a ->> 'spent')::numeric, 'FM999,990.00') else '?' end$n$);
select pg_temp.patch_fn('app.agent_op(text,text,jsonb)'::regprocedure, $o$then a ->> 'credit' else '?' end$o$, $n$then to_char((a ->> 'credit')::numeric, 'FM999,990') else '?' end$n$);
select pg_temp.patch_fn('app.agent_op(text,text,jsonb)'::regprocedure, $o$case when a ->> 'period' ~ '^[0-9-]{10}$' then a ->> 'period' else '?' end$o$, $n$case when pg_input_is_valid(a ->> 'period', 'date') then to_char((a ->> 'period')::date, 'FMMonth FMDD, YYYY') else '?' end$n$);
