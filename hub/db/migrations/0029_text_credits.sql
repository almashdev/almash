-- 0029 (REQ-112, reference platform REQ-1228): a text that waits for Quo credits is never sent late, and the owner hears the
-- cause at once. Tests: hub/db/tests/11_comms_text.sql.
--  - A failed notice tried again with the same key is sent again within 30 minutes, when Quo clearly refused it (no credits, slow
--    down, no key). A text Quo did not answer for may have gone, so it is never sent twice; marketing is not tried again. Before, the replay answered with the failed
--    text's id, which the businesses read as sent. After 30 minutes it is refused: a late notice does more harm than none.
--  - A business's automatic notice (about kind "notice") names no open item: it is refused after STOP.
--  - Quo refusing for credits raises one urgent hub alert; the next text that goes clears it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure,
  $o$  if found then return jsonb_build_object('send', false, 'id', o.id, 'status', o.status, 'replayed', true); end if;$o$,
  $n$  if found and o.status = 'failed' then
    if o.created_at < now() - interval '30 minutes' then raise exception 'This text waited too long and is not sent late.' using errcode = '23P01'; end if;
    if o.kind = 'marketing' then raise exception 'A marketing text is not tried again.' using errcode = '23P01'; end if;
    if coalesce(o.error, '') !~* 'out of credits|slow down|key is not set' then raise exception 'This text may already have gone, so it is not sent twice.' using errcode = '23P01'; end if;
    select * into v_thread from hub.phone_thread where id = o.thread_id;
    if v_thread.marketing_opt_out_at is not null and o.about_kind = 'notice' then raise exception 'This number opted out of texts (STOP).' using errcode = '23P01'; end if;
    update hub.comms_text_out set status = 'approved', error = null where id = o.id and status = 'failed' returning * into o;
    if found then return jsonb_build_object('send', true, 'id', o.id, 'from', (select e164 from hub.comms_line where id = o.line_id), 'to', v_thread.e164, 'status', o.status, 'replayed', true); end if;
    select * into o from hub.comms_text_out where business = p_business and idem_key = p_key;
    return jsonb_build_object('send', false, 'id', o.id, 'status', o.status, 'replayed', true);
  end if;
  if o.id is not null then return jsonb_build_object('send', false, 'id', o.id, 'status', o.status, 'replayed', true); end if;$n$);
select pg_temp.patch_fn('app.comms_text_request(text,text,jsonb)'::regprocedure,
  $o$  if v_kind = 'marketing' then$o$,
  $n$  if v_kind = 'transactional' and p -> 'about' ->> 'kind' = 'notice' and v_thread.marketing_opt_out_at is not null then
    raise exception 'This number opted out of texts (STOP).' using errcode = '23P01';
  end if;
  if v_kind = 'marketing' then$n$);

select pg_temp.patch_fn('app.comms_text_done(uuid,text,text)'::regprocedure,
  $o$  if o.id is null or p_error is not null then return; end if;$o$,
  $n$  if o.id is not null and p_error ~* 'out of credits|prepaid credits' then
    delete from hub.alert_seen s where s.ext_id = 'hub:quo-credits' and not exists (select 1 from hub.alert a where a.ext_id = s.ext_id and a.cleared_at is null);
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    select b.slug, 'hub:quo-credits', 'urgent', 'Texts are not going out: Quo is out of credits',
      'Quo refuses every text until the account is topped up (Quo, Settings, Billing). Switch on auto-recharge so it does not happen again. Texts older than 30 minutes are not sent late; the email of each notice goes instead.', '/phone', now()
    from hub.business b order by (b.slug = 'almash') desc, b.sort, b.slug limit 1
    on conflict (business, ext_id) do update set cleared_at = null, raised_at = now() where hub.alert.cleared_at is not null;
  end if;
  if o.id is null or p_error is not null then return; end if;
  update hub.alert set cleared_at = now() where ext_id = 'hub:quo-credits' and cleared_at is null;$n$);
