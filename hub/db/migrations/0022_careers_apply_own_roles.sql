-- 0022 a business's own key may apply for that business's own roles (the Zillions app's Apply form). almash.ca stays
-- allowed for any role; any other caller must be the role's business.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.careers_apply(text, jsonb)'::regprocedure,
  $o$  if v_email is null or$o$,
  $o$  if p_from_business <> 'almash' and r.business <> p_from_business then
    raise exception 'This role takes applications from its own business or almash.ca only.' using errcode = '22023';
  end if;
  if v_email is null or$o$);
