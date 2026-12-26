-- 0042: a text STOP also stops marketing email of every business on the shared line (REQ-132). STOP and START live here
-- (hub.phone_thread.marketing_opt_out_at). Each business on the line gets the whole list of numbers on STOP: within a minute of a
-- change, and again every hour (POST /internal/v1/comms/stops, kit text-stop). A business that did not take it is tried again
-- after ten minutes, and one that took it before and then not for six hours raises an alert.
create table hub.text_stop_push (
  business text primary key references hub.business on delete cascade,
  hash     text,                                    -- of the last list it took
  sent_at  timestamptz,
  tried_at timestamptz not null,
  error    text check (length(error) <= 200)
);
insert into app.audit_exempt (table_name, why) values ('text_stop_push', 'when each business last took the list of numbers on STOP, refreshed every hour');

create function app.text_stops_due(p_now timestamptz default now()) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  with n as (select coalesce(jsonb_agg(distinct t.e164 order by t.e164), '[]') as numbers from hub.phone_thread t where t.marketing_opt_out_at is not null),
  h as (select numbers, md5(numbers::text) as hash from n)
  select jsonb_build_object('numbers', h.numbers, 'hash', h.hash, 'businesses', coalesce((
    select jsonb_agg(b.slug order by b.slug) from hub.business b left join hub.text_stop_push p on p.business = b.slug
     where app._line_biz(b.slug)
       and (p.business is null or case when p.error is not null then p.tried_at <= p_now - interval '10 minutes'
              else p.hash is distinct from h.hash or p.sent_at <= p_now - interval '1 hour' end)), '[]'))
    from h $$;

create function app.text_stops_done(p_business text, p_hash text, p_error text, p_now timestamptz default now()) returns void language plpgsql
security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  insert into hub.text_stop_push (business, hash, sent_at, tried_at, error)
  values (p_business, case when p_error is null then p_hash end, case when p_error is null then p_now end, p_now, left(p_error, 200))
  on conflict (business) do update set hash = coalesce(excluded.hash, hub.text_stop_push.hash), sent_at = coalesce(excluded.sent_at, hub.text_stop_push.sent_at),
    tried_at = excluded.tried_at, error = excluded.error;
  if p_error is null then
    update hub.alert set cleared_at = p_now where business = p_business and ext_id = 'hub:text-stops' and cleared_at is null;
  else
    insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
    select b.slug, 'hub:text-stops', 'urgent', 'STOP texts do not reach ' || b.name,
           'It has not taken the list of people who texted STOP for 6 hours, so its marketing email could still reach them.', b.public_url || '/', p_now
      from hub.business b join hub.text_stop_push p on p.business = b.slug where b.slug = p_business and p.sent_at <= p_now - interval '6 hours'
    on conflict (business, ext_id) do update set cleared_at = null where hub.alert.cleared_at is not null;
  end if;
end $$;

select app._lock_tables();
select app.attach_audit();
revoke all on function app.text_stops_due(timestamptz), app.text_stops_done(text, text, text, timestamptz) from public;
grant execute on function app.text_stops_due(timestamptz), app.text_stops_done(text, text, text, timestamptz) to hub_app;
