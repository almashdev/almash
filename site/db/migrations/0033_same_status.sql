-- 0033: saving an enquiry with the status or the owner it already has changes nothing and writes no activity line
-- ("An enquiry moved from new to new"). An enquiry nobody has, saved with no owner, counts as unchanged too.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.enquiry_set_status(uuid, text, uuid)'::regprocedure,
  $o$  update app.lead set status = p_status,$o$,
  $n$  if v_old = p_status then return jsonb_build_object('id', p_id, 'status', p_status); end if;
  update app.lead set status = p_status,$n$);
select pg_temp.patch_fn('app.enquiry_assign(uuid, uuid, uuid)'::regprocedure,
  $o$  update app.lead set owner_id = p_to,$o$,
  $n$  if exists (select 1 from app.lead where id = p_id and owner_id is not distinct from p_to) then return jsonb_build_object('id', p_id, 'owner_id', p_to); end if;
  update app.lead set owner_id = p_to,$n$);
update app.schema_marker set version = 33, applied_at = now();
