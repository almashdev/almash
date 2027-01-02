-- 0061 (REQ-011, REQ-018): the shared line is set up here, so only the Quo key is missing; the hub checks that the key's Quo account
-- holds our number and keeps the answer; the owner pastes the key on Phone. docs/changes/hub-0061.md. Tests: hub/db/tests/50_shared_line.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The number of REQ-018, as the owner's form on Phone would save it. A line somebody already saved stays as it is.
insert into hub.comms_line (id, e164, label) select 'main', '+16475753377', 'Almash main line' where not exists (select 1 from hub.comms_line);

-- no_key: none is set. held: the key's account holds our number. other_account: it does not. key_refused: Quo does not take the key.
alter table hub.comms_quo_state
  add column line_state text check (line_state in ('no_key', 'held', 'other_account', 'key_refused')),
  add column line_checked_at timestamptz,
  add column api_key_enc bytea,          -- sealed with HUB_KEY_ENC; this table has no row audit, so it is in no log
  add column api_key_at timestamptz;

-- It shares the alert of the phone link (0057), so a wrong key is one alert and never two.
create function app.quo_line_checked(p_state text) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_was text := (select line_state from hub.comms_quo_state where id);
begin
  if p_state is null or p_state not in ('no_key', 'held', 'other_account', 'key_refused') then raise exception 'Not a state of the line.' using errcode = '22023'; end if;
  update hub.comms_quo_state set line_state = p_state, line_checked_at = now() where id;
  if p_state = 'other_account' then
    perform app._owner_alert('hub:quo-webhook', 'urgent', 'The phone key belongs to another Quo account',
      'The Quo account of the key does not hold our number, so the hub uses it for nothing: no texts, no contacts, no calls here. Make a key in the Almash workspace of Quo (Settings, API) and paste it here. This clears by itself.', '/phone#line');
  elsif p_state = 'key_refused' then
    perform app._owner_alert('hub:quo-webhook', 'urgent', 'Quo does not take the phone key',
      'Texts do not go out. Make a new key in the Almash workspace of Quo (Settings, API) and paste it here. This clears by itself.', '/phone#line');
  elsif v_was in ('other_account', 'key_refused') then
    perform app._hub_alert_clear('hub:quo-webhook');
  end if;
end $$;

-- The sealed key, for the hub's server only, and the owner's save (null: removed). The audit says that it changed, nothing more.
create function app.quo_api_key() returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select encode(s.api_key_enc, 'base64') from hub.comms_quo_state s where s.id;
$$;
create function app.quo_api_key_save(p_actor uuid, p_key_enc bytea) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform app._require_owner(p_actor); perform app._act(p_actor);
  update hub.comms_quo_state set api_key_enc = p_key_enc, api_key_at = case when p_key_enc is not null then now() end where id;
  perform app._audit_write(case when p_key_enc is null then 'quo_key_removed' else 'quo_key_changed' end, null, 'quo_key', null, '{}');
end $$;

-- The number a business may show and text from: null until the key's account is known to hold it, and for a business not on the line.
create function app.comms_line_number(p_business text) returns text language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select l.e164 from hub.comms_line l where app._line_biz(p_business) and (select s.line_state = 'held' from hub.comms_quo_state s where s.id) order by l.created_at limit 1;
$$;

-- A text of this business that went out under this key: a repeated request gets its answer also while the line is closed.
create function app.comms_text_sent(p_business text, p_key text) returns uuid language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select o.id from hub.comms_text_out o where o.business = p_business and o.idem_key = p_key and o.status = 'sent';
$$;

select pg_temp.patch_fn('app.quo_status(uuid)'::regprocedure, $o$'webhook_at', s.webhook_at,$o$, $n$'webhook_at', s.webhook_at, 'line_state', s.line_state, 'key_at', s.api_key_at,$n$);

revoke all on function app.quo_line_checked(text), app.comms_line_number(text), app.comms_text_sent(text, text), app.quo_api_key(), app.quo_api_key_save(uuid, bytea) from public;
grant execute on function app.quo_line_checked(text), app.comms_line_number(text), app.comms_text_sent(text, text), app.quo_api_key(), app.quo_api_key_save(uuid, bytea) to hub_app;
