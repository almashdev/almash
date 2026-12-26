-- 0050 (REQ-144): a milestone also reaches the owner's phone, as a text from the shared line; the email of 0049 stays.
-- To the setting milestones.text_to, else the mobile saved on the owner's staff record; with neither, only the email goes.
-- Inside the text hours only (alerts.text_hours): what was reached outside them (the last 18 hours) goes in one text when
-- they open. The hub keeps its own milestone text out of the phone inbox (src/lib/phone/quo-event.ts).
-- Each milestone is texted at most once. docs/changes/hub-0050.md. Tests: hub/db/tests/45_milestones.sql.
alter table hub.milestone_hit add column texted_at timestamptz;

-- The one text to send now, marked as sent: {from, to, body}; null when there is none or it may not go.
create function app.milestone_text(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_to text := coalesce((select nullif(btrim(value #>> '{}'), '') from hub.setting where key = 'milestones.text_to'),
                        (select phone_e164 from hub.staff where is_owner and status = 'active'));
  v_from text := (select e164 from hub.comms_line order by created_at, id limit 1);
  v_body text;
begin
  if v_to is null or v_to !~ '^\+[1-9][0-9]{6,14}$' or v_from is null or app._text_hours_next(p_now) is not null then return null; end if;
  with due as (
    update hub.milestone_hit set texted_at = p_now where at > p_now - interval '18 hours' and texted_at is null returning scope, metric, step
  ), top as (
    select scope, metric, max(step) as step from due group by scope, metric
  )
  select string_agg(coalesce(b.name, 'All businesses') || ': ' || t.step || case t.metric when 'live' then ' visitors at once' else ' requests in a day' end,
                    '; ' order by (t.scope <> 'all'), b.name, t.metric)
    into v_body from top t left join hub.business b on b.slug = t.scope;
  if v_body is null then return null; end if;
  return jsonb_build_object('from', v_from, 'to', v_to, 'body', left('Milestone. ' || v_body || '.', 450));
end $$;

revoke all on function app.milestone_text(timestamptz) from public;
grant execute on function app.milestone_text(timestamptz) to hub_app;
