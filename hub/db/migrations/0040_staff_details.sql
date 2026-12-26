-- 0040: staff are asked for the details we still miss (REQ-112; reference platform REQ-0013). A person fills in their
-- mobile number, birthday, home address and where their pay goes on My settings. While something is missing they get one
-- email with every missing item: every 3 days for the first four, then every 7, never in their first two days. It stops
-- by itself when nothing is missing. Never asked: the owner, administrators, demo accounts, and anyone who cannot sign in.
-- Pay goes by email money (e-Transfer or Wise), so the hub holds no bank account number.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

create table hub.staff_details (
  staff_id     uuid primary key references hub.staff on delete cascade,
  home_address text check (length(home_address) between 10 and 300),
  pay_method   text check (pay_method in ('etransfer', 'wise')),
  pay_email    citext check (pay_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(pay_email) <= 200),
  asks         int not null default 0 check (asks >= 0),   -- how often they were emailed about what is missing
  last_ask_on  date,
  updated_at   timestamptz not null default now(),
  check ((pay_method is null) = (pay_email is null))
);
-- the audit log says that these changed, never what they are
select pg_temp.patch_fn('app._audit_row()'::regprocedure, $o$  v_id := coalesce($o$, $n$  if tg_table_name = 'staff_details' then
    select v_old || coalesce(jsonb_object_agg(k, 'hidden') filter (where v_old ->> k is not null), '{}'),
           v_new || coalesce(jsonb_object_agg(k, case when v_new ->> k is distinct from v_old ->> k then 'changed' else 'hidden' end) filter (where v_new ->> k is not null), '{}')
      into v_old, v_new from unnest(array['home_address', 'pay_email']) k;
    v_row := coalesce(v_new, v_old);
  end if;
  v_id := coalesce($n$);

-- What only this person can give and has not, in the order it matters. Names of items, never a value.
create function app._staff_missing(p_staff uuid) returns text[] language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select array_remove(array[
      case when d.pay_email is null then 'where your pay goes' end, case when s.phone_e164 is null then 'your mobile number' end,
      case when d.home_address is null then 'your home address' end, case when s.birthday_month is null then 'your birthday (month and day only)' end], null)
    from hub.staff s left join hub.staff_details d on d.staff_id = s.id
   where s.id = p_staff and not s.is_owner and not s.is_demo and s.status = 'active' and s.email not like '%.invalid'
     and exists (select 1 from hub.membership m join hub.role_catalog r on r.business = m.business and r.role = m.role where m.staff_id = s.id and m.status = 'active' having not bool_or(r.is_admin)) $$;

create function app.staff_details_get(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select jsonb_build_object('phone', s.phone_e164, 'birthday_month', s.birthday_month, 'birthday_day', s.birthday_day, 'home_address', d.home_address, 'pay_method', d.pay_method, 'pay_email', d.pay_email,
      'missing', coalesce(to_jsonb(app._staff_missing(s.id)), '[]'::jsonb))
    from hub.staff s left join hub.staff_details d on d.staff_id = s.id where s.id = p_staff $$;

-- the person's own record only. An empty field leaves what is there.
create function app.staff_details_save(p_staff uuid, p jsonb) returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_phone text := nullif(regexp_replace(coalesce(p ->> 'phone', ''), '[^0-9+]', '', 'g'), ''); v_home text := nullif(btrim(regexp_replace(coalesce(p ->> 'home_address', ''), '\s+', ' ', 'g')), '');
  v_mail text := nullif(btrim(coalesce(p ->> 'pay_email', '')), ''); v_way text := nullif(p ->> 'pay_method', '');
begin
  if not exists (select 1 from hub.staff where id = p_staff and status = 'active') then raise exception 'Sign in again to change your details.' using errcode = '42501'; end if;
  perform app._act(p_staff);
  if v_phone ~ '^1?[2-9][0-9]{9}$' then v_phone := '+1' || right(v_phone, 10); end if;
  if v_phone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'Write the mobile number with its area code, and + and the country code outside Canada.' using errcode = '22023'; end if;
  if length(v_home) not between 10 and 300 then raise exception 'Write the full home address with the postal code.' using errcode = '22023'; end if;
  if (v_mail is null) <> (v_way is null) then raise exception 'Choose how we pay you and write the email it goes to.' using errcode = '22023'; end if;
  if v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email address does not look right.' using errcode = '22023'; end if;
  if v_phone is not null then update hub.staff set phone_e164 = v_phone where id = p_staff and phone_e164 is distinct from v_phone; end if;
  insert into hub.staff_details (staff_id, home_address, pay_method, pay_email) values (p_staff, v_home, v_way, v_mail)
  on conflict (staff_id) do update set home_address = coalesce(excluded.home_address, hub.staff_details.home_address), pay_method = coalesce(excluded.pay_method, hub.staff_details.pay_method),
    pay_email = coalesce(excluded.pay_email, hub.staff_details.pay_email), updated_at = now();
end $$;

-- from the minute tick; it writes only between 10 AM and 6 PM Toronto. One person's error never stops the others.
create function app.staff_details_ask(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; v text[]; v_day date := (p_now at time zone 'America/Toronto')::date; n int := 0;
begin
  if extract(hour from p_now at time zone 'America/Toronto') not between 10 and 17 then return 0; end if;
  for r in select s.id, split_part(s.name, ' ', 1) as first_name, coalesce(d.asks, 0) as asks from hub.staff s left join hub.staff_details d on d.staff_id = s.id
            where s.status = 'active' and not s.is_owner and s.created_at <= p_now - interval '2 days'
              and (d.last_ask_on is null or v_day - d.last_ask_on >= case when d.asks < 4 then 3 else 7 end) order by s.id loop
    begin
      v := app._staff_missing(r.id);
      continue when coalesce(cardinality(v), 0) = 0;
      perform app._mail(r.id, 'staff_details_needed', 'We still need a few details from you', 'A few details are missing',
        array['Hi ' || r.first_name || ', we still need ' || case when cardinality(v) = 1 then v[1] else array_to_string(v[1:cardinality(v) - 1], ', ') || ' and ' || v[cardinality(v)] end || '.',
              'It takes about two minutes. Only you and the owner see them.'],
        'Add my details', replace(app._welcome_url(), '/welcome', '/preferences#details'), 'details:' || r.id || ':' || v_day);
      insert into hub.staff_details (staff_id, asks, last_ask_on) values (r.id, 1, v_day) on conflict (staff_id) do update set asks = hub.staff_details.asks + 1, last_ask_on = excluded.last_ask_on;
      n := n + 1;
    exception when others then raise warning 'staff_details_ask %: %', r.id, sqlerrm;
    end;
  end loop;
  return n;
end $$;

-- the owner sees on the Staff page what is there and what is missing
select pg_temp.patch_fn('app.portal_staff(uuid)'::regprocedure, $o$'status', s.status, 'is_owner', s.is_owner,$o$, $n$'status', s.status, 'is_owner', s.is_owner, 'details', app.staff_details_get(s.id),$n$);

select app._lock_tables();
select app.attach_audit();
revoke all on function app._staff_missing(uuid), app.staff_details_get(uuid), app.staff_details_save(uuid, jsonb), app.staff_details_ask(timestamptz) from public;
grant execute on function app.staff_details_get(uuid), app.staff_details_save(uuid, jsonb), app.staff_details_ask(timestamptz) to hub_app;
