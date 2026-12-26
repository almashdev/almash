-- kit live map: only signed-in staff read it, nothing private is stored, a visit ends, comes back and is deleted after 8 days.
select test.suite('kit live map');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000038a1', 'map.sales@example.test', 'Map Sales', 'sales', false, true), ('00000000-0000-4000-8000-0000000038a2', 'map.crew@example.test', 'Map Crew', 'crew', false, true),
  ('00000000-0000-4000-8000-0000000038a3', 'map.gone@example.test', 'Map Gone', 'sales', false, false);
delete from app.visit_live;
create function pg_temp.seen(p_n text, p_event text, p_path text, p_more jsonb default '{}'::jsonb) returns boolean language sql as $$
  select app.visit_seen(jsonb_build_object('session', 'session-' || p_n, 'visitor', 'visitor-' || p_n, 'event', p_event, 'path', p_path) || p_more) $$;
create function pg_temp.pin(p_n text) returns jsonb language sql as $$
  select x from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'id' = 'visit:' || (select max(id) from app.visit_live where visitor = 'visitor-' || p_n) $$;
create function pg_temp.topic() returns bigint language sql as $$ select coalesce((select version from app.live_topic where topic = 'visitors'), 0) $$;

-- who may read it
select test.throws('without the second step', $$ select app.live_map('{"by": "00000000-0000-4000-8000-0000000038a1", "aal": "aal1"}') $$, 'second step');
select test.throws('another role', $$ select app.live_map('{"by": "00000000-0000-4000-8000-0000000038a2", "aal": "aal2"}') $$, 'access');
select test.throws('a person who left', $$ select app.live_map('{"by": "00000000-0000-4000-8000-0000000038a3", "aal": "aal2"}') $$, 'access');
select test.throws('the small read asks for the same access', $$ select app.live_map('{"by": "00000000-0000-4000-8000-0000000038a2", "aal": "aal2", "part": "now"}') $$, 'access');
select test.throws('nobody', $$ select app.live_map('{"aal": "aal2"}') $$, 'access');
select test.eq('Sales reads it', app.live_map('{"by": "00000000-0000-4000-8000-0000000038a1", "aal": "aal2"}') ? 'pins', true);
select test.eq('a browser never calls any of it', (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x,
  unnest(array['app.visit_seen(jsonb)', 'app.live_map(jsonb)', 'app.live_map_data()', 'app.visit_live_purge()', 'app.live_map_now()', 'app.live_map_pins(timestamptz)']) f), false);
select test.eq('the visits are closed to browsers', has_table_privilege('anon', 'app.visit_live', 'select') or not (select relrowsecurity from pg_class where oid = 'app.visit_live'::regclass), false);

-- what is stored
select test.eq('a page is kept', pg_temp.seen('one', 'page', '/services?email=a@example.test#top', '{"lat": "43.70011", "lng": "-79.41637", "city": "Toronto", "region": "ON", "country": "CA", "source": "google", "device": "phone"}'), true);
select test.eq('without its query, about 1 km', (select concat_ws(' ', path, lat, lng) from app.visit_live where visitor = 'visitor-one'), '/services 43.70 -79.42');
select pg_temp.seen('two', 'page', '/pay/0f0f0f0f-1111-4222-8333-444444444444', '{"lat": "143", "lng": "9"}');
select test.eq('a private key is masked, an impossible place dropped', (select path = '/pay/private' and lat is null and lng is null from app.visit_live where visitor = 'visitor-two'), true);
select test.eq('junk is refused', pg_temp.seen('x y', 'page', '/') or pg_temp.seen('three', 'open', '/') or pg_temp.seen('three', 'page', 'javascript:1') or app.visit_seen('{}'), false);

-- live, away, back
select test.eq('live now', (app.live_map_data() ->> 'live_now')::int = 2 and (pg_temp.pin('one') ->> 'live')::boolean, true);
select test.eq('no place is counted, and in the list', (app.live_map_data() ->> 'unplaced')::int = (select count(*) from jsonb_array_elements(app.live_map_data() -> 'pins') x where x -> 'lat' = 'null') and pg_temp.pin('two') is not null, true);
select test.eq('seven days, the empty ones too', jsonb_array_length(app.live_map_data() -> 'days'), 7);
update app.visit_live set last_seen = now() - interval '100 seconds', first_seen = now() - interval '10 minutes' where visitor = 'visitor-one';
create temp table t0 as select pg_temp.topic() as v;
select pg_temp.seen('one', 'beat', '/services');
select test.eq('a beat keeps a reader on the map, and the screens quiet', (select last_seen > now() - interval '5 seconds' from app.visit_live where visitor = 'visitor-one') and pg_temp.topic() = (select v from t0), true);
select pg_temp.seen('one', 'end', '/services');
select test.eq('leaving ends it and wakes the screens', not (pg_temp.pin('one') ->> 'live')::boolean and pg_temp.topic() > (select v from t0), true);
select pg_temp.seen('one', 'page', '/about');
select test.eq('coming back is the same visit', (select count(*) = 1 and max(pages) = 2 from app.visit_live where visitor = 'visitor-one'), true);
update app.visit_live set last_seen = now() - interval '3 hours', first_seen = now() - interval '4 hours' where visitor = 'visitor-one';
select pg_temp.seen('one', 'page', '/');
select test.eq('after 30 quiet minutes it is a new one, one pin a person', (select count(*) from app.visit_live where visitor = 'visitor-one') = 2
  and (select count(*) from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'kind' = 'visitor') = 2, true);
select test.eq('one address cannot fill the map', (select count(*) filter (where app.visit_seen(jsonb_build_object('session', 'flood-session-' || n, 'visitor', 'visitor-flood', 'path', '/'))) from generate_series(1, 60) n), 40::bigint);
delete from app.visit_live where visitor = 'visitor-flood';

-- a lead stands on its visit, once
insert into app.lead (id, name, email, visitor) values ('00000000-0000-4000-8000-0000000038b1', 'Ann Person', 'ann.person@example.test', 'visitor-one');
create temp table m as select app.live_map_data() as d;
select test.eq('a lead takes the place of its visit', (select x ->> 'live' = 'true' and x ->> 'href' = '/staff/leads/00000000-0000-4000-8000-0000000038b1' and x ->> 'level' = 'hot' from m, jsonb_array_elements(d -> 'pins') x where x ->> 'id' = 'lead:00000000-0000-4000-8000-0000000038b1')
  and not exists (select 1 from m, jsonb_array_elements(d -> 'pins') x where x ->> 'id' like 'visit:%' and x ->> 'path' = '/'), true);
-- a person with two leads is on the site once: the newest lead is live, the older one is not
insert into app.lead (id, name, email, visitor, created_at) values ('00000000-0000-4000-8000-0000000038b2', 'Ann Person', 'ann.person@example.test', 'visitor-one', now() - interval '1 hour');
select test.eq('one person is live once', (select count(*) filter (where (x ->> 'live')::boolean) = 1 and bool_or((x ->> 'live')::boolean and x ->> 'id' = 'lead:00000000-0000-4000-8000-0000000038b1') and count(*) = 2
  from jsonb_array_elements(app.live_map_data() -> 'pins') x where x ->> 'id' like 'lead:00000000-0000-4000-8000-0000000038b%'), true);
select test.eq('no name, email or key leaves the database', (select d::text ~* 'ann|example\.test|visitor-|session-' from m), false);

-- the small read: the same people under the same pins, nobody else, and a mark that moves with a new lead
create temp table n as select app.live_map('{"by": "00000000-0000-4000-8000-0000000038a1", "aal": "aal2", "part": "now"}') as d;
select test.eq('it names exactly the pins that are live', (select array_agg(x ->> 'id' order by x ->> 'id') from n, jsonb_array_elements(d -> 'now') x),
  (select array_agg(x ->> 'id' order by x ->> 'id') from jsonb_array_elements(app.live_map_data() -> 'pins') x where (x ->> 'live')::boolean));
select test.eq('and counts them the same', (select (d ->> 'live_now')::int from n), (app.live_map_data() ->> 'live_now')::int);
select test.eq('no key leaves in it', (select d::text ~* 'ann|example\.test|visitor-|session-' from n), false);
insert into app.lead (id, name, email, visitor, created_at) values ('00000000-0000-4000-8000-0000000038b3', 'Bea Person', 'bea.person@example.test', null, now() - interval '3 hours');
select test.eq('the mark moves with a lead, also one that is not the newest', app.live_map_now() ->> 'mark' <> (select d ->> 'mark' from n), true);
select pg_temp.seen('one', 'end', '/');
select test.eq('who left is not in it', not exists (select 1 from jsonb_array_elements(app.live_map_now() -> 'now') x where x ->> 'id' = 'lead:00000000-0000-4000-8000-0000000038b1'), true);
delete from app.lead where id = '00000000-0000-4000-8000-0000000038b3';

-- kept 8 days
update app.visit_live set last_seen = now() - interval '9 days', first_seen = now() - interval '9 days' where visitor = 'visitor-two';
select test.eq('one is deleted', app.visit_live_purge(), 1);
select test.eq('deleted after 8 days', not exists (select 1 from app.visit_live where visitor = 'visitor-two'), true);
delete from app.visit_live;
delete from app.lead where id in ('00000000-0000-4000-8000-0000000038b1', '00000000-0000-4000-8000-0000000038b2');
