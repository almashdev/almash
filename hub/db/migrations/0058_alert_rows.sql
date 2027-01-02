-- 0058_alert_rows: the alert about a payment page opens the card of its business (REQ-156). See docs/changes/hub-0058.md.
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

select pg_temp.patch_fn('app._payment_page_alert(text,timestamptz)'::regprocedure, $o$'/businesses'$o$, $n$'/businesses#b-' || p_business$n$);
-- what is still open from before
update hub.alert set url = '/businesses#b-' || business where ext_id = 'hub:payment-page' and url = '/businesses' and cleared_at is null;
