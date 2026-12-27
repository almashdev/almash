-- what a brand writes before leads.sql.tmpl, over the kit's own tables
create type app.lead_who as (name text, email text, phone text, account_id uuid, form text, since timestamptz);
create table app.kit_lead_opt (key text primary key, value integer not null);
alter table app.kit_lead_opt enable row level security;
insert into app.kit_lead_opt values ('capture_on', 1), ('capture_minutes', 10), ('finish_on', 1), ('finish_minutes', 60), ('follow_minutes', 30), ('claim_minutes', 15), ('keep_days', 180);
create table app.kit_lead_said (lead_id uuid not null, staff_id uuid, text text not null, at timestamptz not null default clock_timestamp());
alter table app.kit_lead_said enable row level security;
grant select on app.kit_lead_opt, app.kit_lead_said to service_role;
create function app.lead_opt(p_key text) returns integer language sql stable security definer set search_path = app, pg_temp as $$ select value from app.kit_lead_opt where key = p_key $$;
create function app.lead_account(p_account uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$ select jsonb_build_object('name', name, 'email', email) from app.staff where id = p_account $$;
create function app.lead_sent_since(p app.lead_who) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select exists (select 1 from app.lead l where l.source = 'website' and l.email = p.email and l.created_at >= p.since) $$;
create function app.lead_quiet(p app.lead_who) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select p.email like 'quiet%' $$;
create function app.lead_open(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select id into v from app.lead where status in ('new', 'contacted') and (email = p ->> 'email' or phone = p ->> 'phone') order by created_at desc limit 1;
  if v is not null then return jsonb_build_object('id', v, 'new', false); end if;
  insert into app.lead (name, email, phone, source, path, visitor) values (p ->> 'name', p ->> 'email', p ->> 'phone', p ->> 'source', p ->> 'about', p ->> 'visitor') returning id into v;
  return jsonb_build_object('id', v, 'new', true);
end $$;
create function app.lead_say(p_lead uuid, p_staff uuid, p_text text) returns void language sql security definer set search_path = app, pg_temp as $$ insert into app.kit_lead_said (lead_id, staff_id, text) values (p_lead, p_staff, p_text) $$;
create function app.lead_todo(p_lead uuid, p_title text) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.todo set done_at = now() where source = 'lead:' || p_lead and done_at is null;
  insert into app.todo (title, source) select p_title, 'lead:' || p_lead where p_title is not null $$;
create function app.lead_may(p_staff uuid, p_lead uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select exists (select 1 from app.staff where id = p_staff and active and role in ('admin', 'sales')) $$;
create function app.lead_form_sent(p_lead uuid, p_form text) returns void language sql security definer set search_path = app, pg_temp as $$ insert into app.kit_lead_said (lead_id, text) values (p_lead, 'They sent the form after all.') $$;
