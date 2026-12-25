-- kit lead dashboard: every source once, wins matched by lead, email or phone inside 60 days, ranges, games; and why a visitor is hot.
select test.suite('kit lead dashboard');
create table public.d_lead (id text, at timestamptz, label text, followed boolean, email text, phone text);
create table public.d_win (at timestamptz, lead_id text, email text, phone text, booked boolean, revenue_cents bigint, discount_cents bigint);
create table public.d_play (at timestamptz, game text, prize text, claimed boolean, lead_id text);
create function app.dash_leads(p_from timestamptz) returns setof public.d_lead language sql stable as $$ select * from public.d_lead where at >= p_from $$;
create function app.dash_wins(p_from timestamptz) returns setof public.d_win language sql stable as $$ select * from public.d_win where at >= p_from $$;
create function app.dash_plays(p_from timestamptz) returns setof public.d_play language sql stable as $$ select * from public.d_play where at >= p_from $$;
grant select on public.d_lead, public.d_win, public.d_play to kit_owner;
insert into public.d_lead values ('a', now() - interval '3 days', 'Contact form', true, 'Ann@Example.test', null), ('b', now() - interval '3 days', 'Contact form', false, null, '+1 555 010 0100'),
  ('c', now() - interval '40 days', 'Live chat', true, 'c@example.test', null), ('d', now() - interval '2 days', 'Discount games', true, 'd@example.test', null);
insert into public.d_win values (now() - interval '1 day', null, 'ann@example.test', '5550100100', true, 10000, 500), (now() - interval '1 day', null, 'ann@example.test', null, false, 99999, 0),
  (now() - interval '50 days', null, 'c@example.test', null, true, 7000, 0), (now() - interval '1 day', 'd', null, null, true, 2000, 100);
insert into public.d_win values (now() - interval '1 day', null, 'b2@example.test', '555 010 0100', true, 4000, 0);
insert into public.d_play values (now() - interval '2 days', 'wheel', '10% off', true, 'd'), (now() - interval '2 days', 'wheel', null, false, null);
create temp table r as select app.lead_dashboard('{"range": "7"}') as v;
select test.eq('totals of 7 days', (select v -> 'totals' ->> 'seen' || ':' || (v -> 'totals' ->> 'captured') || ':' || (v -> 'totals' ->> 'requested') || ':' || (v -> 'totals' ->> 'booked') from r), '2:3:3:3');
select test.eq('an order matching two leads counts once, a lead with two orders counts its best one', (select x ->> 'revenue_cents' from r, jsonb_array_elements(v -> 'sources') x where x ->> 'label' = 'Contact form'), '14000');
select test.eq('seven days are seven bars, and they add up', (select jsonb_array_length(v -> 'series') || ':' || (select sum((x ->> 'captured')::int) from jsonb_array_elements(v -> 'series') x) from r), '7:3');
select test.eq('games: plays, claims and wins', (select v -> 'games' -> 'by_game' -> 0 ->> 'plays' || ':' || (v -> 'games' -> 'by_game' -> 0 ->> 'claims') || ':' || (v -> 'games' -> 'by_game' -> 0 ->> 'booked') from r), '2:1:1');
select test.eq('an order from before the lead is not its win', (select x ->> 'booked' from jsonb_array_elements(app.lead_dashboard('{"range": "90"}') -> 'sources') x where x ->> 'label' = 'Live chat'), '0');
select test.eq('today goes by the hour, all time by the month, anything else is 30 days', (app.lead_dashboard('{"range": "today"}') ->> 'unit') || ':' || (app.lead_dashboard('{"range": "all"}') ->> 'unit') || ':' || (app.lead_dashboard('{"range": "x"}') ->> 'range'), 'hour:month:30');
insert into app.visitor_signal (visitor, kind, path) values ('hot1', 'page_view', '/'), ('hot1', 'page_view', '/a'), ('hot1', 'contact_click', '/'), ('hot1', 'quote_seen', '/');
select test.eq('why a visitor is hot, strongest first', app.hot_reasons('hot1', 82), 'Score 82: Tapped to call or write; Asked for a price; Looked at 2 pages');
select test.eq('a visitor with no signals has a score only', app.hot_reasons('nobody', 61), 'Score 61');
select test.eq('a visitor or a signed-in person never calls them', (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x, unnest(array['app.lead_dashboard(jsonb)', 'app.hot_reasons(text,integer)']) f), false);
drop function app.dash_leads(timestamptz), app.dash_wins(timestamptz), app.dash_plays(timestamptz);
drop table public.d_lead, public.d_win, public.d_play;
