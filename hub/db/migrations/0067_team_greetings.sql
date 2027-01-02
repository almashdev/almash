-- 0067_team_greetings: everybody on the team gets a short greeting on a major holiday, by itself (REQ-150).
-- The businesses greet their customers and leave staff out. The staff of every business are one team with one sign-in here, so the
-- greeting is sent once, from Almash, not once by each business.
--   * Ten holidays. One email a person, on the day, between 10 AM and 6 PM Toronto. A day that was missed is not greeted late.
--   * hub.setting 'team.greetings' switches it off. Demo accounts and people who are not active get none.
-- Rollback: the previous image does not call it.

insert into hub.setting (key, value) values ('team.greetings', 'true') on conflict (key) do nothing;

-- the holiday of a day, the first one when two fall together. The two Eids follow the calculated calendar, the same days as the
-- greetings to customers in the shared library; their dates end in 2036.
create function app._team_holiday(p_day date) returns table (code text, subject text, message text)
language sql immutable set search_path = pg_catalog as $$
  select h.code, h.subject, h.message from (values
    (1, 'new_year', 'Happy New Year', 'Thank you for everything you did this past year. We wish you a safe, healthy and happy new one.', p_day = make_date(extract(year from p_day)::int, 1, 1)),
    (2, 'eid_al_fitr', 'Eid Mubarak', 'To you and everyone celebrating Eid al-Fitr, we wish you a joyful day with family, friends and plenty of good food.',
      p_day = any ('{2027-03-09,2028-02-26,2029-02-14,2030-02-04,2031-01-24,2032-01-14,2033-01-03,2033-12-23,2034-12-12,2035-12-01,2036-11-19}'::date[])),
    (3, 'eid_al_adha', 'Eid Mubarak', 'To you and everyone celebrating Eid al-Adha, we wish you a blessed day with your family and community.',
      p_day = any ('{2027-05-16,2028-05-05,2029-04-24,2030-04-13,2031-04-02,2032-03-22,2033-03-12,2034-03-01,2035-02-19,2036-02-08}'::date[])),
    (4, 'family_day', 'Happy Family Day', 'We hope you get to spend today with the people who matter most to you.', extract(month from p_day) = 2 and extract(isodow from p_day) = 1 and extract(day from p_day) between 15 and 21),
    (5, 'good_friday', 'Have a peaceful Good Friday', 'To you and everyone observing Good Friday, we wish you a quiet and restful day.', p_day = app._easter(extract(year from p_day)::int) - 2),
    (6, 'easter', 'Happy Easter', 'To you and everyone celebrating, we wish you a bright and happy Easter with your family.', p_day = app._easter(extract(year from p_day)::int)),
    (7, 'canada_day', 'Happy Canada Day', 'We wish you a great day of fireworks, food and friends.', p_day = make_date(extract(year from p_day)::int, 7, 1)),
    (8, 'labour_day', 'Happy Labour Day', 'Thank you for the work you do. We hope you find time to rest today.', extract(month from p_day) = 9 and extract(isodow from p_day) = 1 and extract(day from p_day) <= 7),
    (9, 'thanksgiving', 'Happy Thanksgiving', 'We are thankful for you. We wish you a full table and good company.', extract(month from p_day) = 10 and extract(isodow from p_day) = 1 and extract(day from p_day) between 8 and 14),
    (10, 'christmas', 'Merry Christmas', 'We wish you a warm and peaceful day with the people you love.', p_day = make_date(extract(year from p_day)::int, 12, 25))
  ) h (n, code, subject, message, today) where h.today order by h.n limit 1;
$$;

-- from the minute tick. One person's error never stops the others; the key keeps it to one email each.
create function app.team_greet(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r record; h record; v_day date := (p_now at time zone 'America/Toronto')::date; n int := 0;
begin
  if extract(hour from p_now at time zone 'America/Toronto') not between 10 and 17 or not coalesce((app._setting('team.greetings') #>> '{}')::boolean, false) then return 0; end if;
  select * into h from app._team_holiday(v_day);
  if not found then return 0; end if;
  for r in select s.id, split_part(s.name, ' ', 1) as first_name, 'team_greeting:' || h.code || ':' || v_day || ':' || s.id as key from hub.staff s
            where s.status = 'active' and not s.is_demo and not exists (select 1 from hub.email_outbox o where o.dedupe_key = 'team_greeting:' || h.code || ':' || v_day || ':' || s.id) order by s.id loop
    begin
      if app._mail(r.id, 'staff_holiday_greeting', h.subject, h.subject, array['Hi ' || r.first_name || ',', h.message, 'From all of us at Almash.'], null, null, r.key) is not null then n := n + 1; end if;
    exception when others then raise warning 'team_greet %: %', r.id, sqlerrm;
    end;
  end loop;
  return n;
end $$;

revoke all on function app._team_holiday(date), app.team_greet(timestamptz) from public;
grant execute on function app.team_greet(timestamptz) to hub_app;
