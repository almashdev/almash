-- 16: who is on the site now, for the hub's count (0038, REQ-144). No pins, no private paths kept whole, old visits go.
select test.suite('16 live map');
delete from app.visit_live where true;
select test.ok('a page view is kept', app.visit_seen('{"event":"page","session":"sess-aaaaaaaa","visitor":"visitor-aaaaaaaa","path":"/about?x=secret"}'));
select test.eq('without its query', (select path from app.visit_live), '/about');
select test.eq('one visitor now', (app.live_map_data() ->> 'live_now')::int, 1);
select test.eq('no enquiry on the map', (select count(*) from app.live_map_pins(now() - interval '7 days')), 0::bigint);
select test.ok('the page closes', app.visit_seen('{"event":"end","session":"sess-aaaaaaaa","visitor":"visitor-aaaaaaaa"}'));
select test.eq('nobody now', (app.live_map_data() ->> 'live_now')::int, 0);
select app.visit_seen('{"event":"page","session":"sess-bbbbbbbb","visitor":"visitor-bbbbbbbb","path":"/brands"}');
select app.visit_seen('{"event":"page","session":"sess-bbbbbbbb","visitor":"visitor-cccccccc","path":"/brands"}');
select test.eq('one open tab counts once when the daily key changes', (app.live_map_data() ->> 'live_now')::int, 1);
update app.visit_live set last_seen = now() - interval '9 days' where true;
select test.eq('visits older than eight days go', app.visit_live_purge(), 3);
select test.eq('the server role cannot read the visits', (select has_table_privilege('alm_app', 'app.visit_live', 'select')), false);
