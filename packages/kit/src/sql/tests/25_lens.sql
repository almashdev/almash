-- kit lens: clicks, page copies, live watching and the privacy rules (REQ-103, ported Lens).
select test.suite('kit lens');
insert into app.staff (id, email, name, role) values
  ('00000000-0000-4000-8000-00000000a001', 'lens-admin@example.test', 'Lens Admin', 'admin'),
  ('00000000-0000-4000-8000-00000000a002', 'lens-sales@example.test', 'Lens Sales', 'sales');
insert into app.staff (id, email, name, role, active) values ('00000000-0000-4000-8000-00000000a003', 'lens-gone@example.test', 'Lens Gone', 'sales', false);
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-00000000a004', 'lens-finance@example.test', 'Lens Finance', 'finance');
set role service_role;
select test.eq('the recorder is on by default', (app.lens_state() ->> 'on')::boolean, true);
-- a page start, then a batch with clicks and a copy
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "pv": "22222222-2222-4222-8222-222222222222", "visitor": "vkey-aaaa-0001", "path": "/pricing", "dev": "desktop", "vw": 1280, "vh": 800, "dh": 3000, "depth": 30, "act": 0, "clicks": [], "start": true, "channel": "chatgpt", "grp": "ai"}');
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "pv": "22222222-2222-4222-8222-222222222222", "visitor": "vkey-aaaa-0001", "path": "/pricing", "dev": "desktop", "vw": 1280, "vh": 800, "dh": 3000, "depth": 80, "act": 9000,
  "clicks": [{"k": "c", "x": 500, "y": 300, "sel": "button.cta"}, {"k": "r", "x": 501, "y": 301, "sel": "button.cta"}, {"k": "d", "x": 10, "y": 20, "sel": "div.card"}, {"k": "zz", "x": 1, "y": 1, "sel": ""}],
  "z": "H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA=", "track": [[0, 0, 10, 10], [500, 2, 20, 20]]}');
-- a minimal payload (no depth, no active time) is stored with defaults
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "pv": "33333333-3333-4333-8333-333333333333", "visitor": "vkey-aaaa-0001", "path": "/", "dev": "phone"}');
-- a signed-in person: clicks only, never a copy
select app.lens_ingest('{"sid": "44444444-4444-4444-8444-444444444444", "pv": "55555555-5555-4555-8555-555555555555", "visitor": "vkey-bbbb-0002", "signed_in": true, "path": "/pricing", "dev": "desktop", "vw": 1280, "vh": 800, "dh": 3000,
  "clicks": [{"k": "c", "x": 100, "y": 100, "sel": "a"}], "z": "H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA="}');
-- a copy that is not gzip is refused
select app.lens_ingest('{"sid": "66666666-6666-4666-8666-666666666666", "pv": "77777777-7777-4777-8777-777777777777", "visitor": "vkey-cccc-0003", "path": "/about", "dev": "desktop", "z": "PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=="}');
reset role;
select test.eq('one view row per page view, four in all', (select count(*) from app.lens_view), 4::bigint);
select test.eq('the view counts clicks, rage and dead (a bad kind counts as a click, never stored)', (select clicks || '/' || rage || '/' || dead || '/' || max_depth from app.lens_view where path = '/pricing' and session_id = '11111111-1111-4111-8111-111111111111'), '4/1/1/80');
select test.eq('only the three good clicks are stored', (select count(*) from app.lens_click c join app.lens_view v on v.id = c.view_id where v.session_id = '11111111-1111-4111-8111-111111111111'), 3::bigint);
select test.eq('a minimal payload keeps depth and active time at 0', (select max_depth + active_ms from app.lens_view where path = '/'), 0);
select test.eq('the sampled page copy is kept', (select count(*) from app.lens_recording where session_id = '11111111-1111-4111-8111-111111111111'), 1::bigint);
select test.eq('a signed-in person never has a page copy', (select count(*) from app.lens_recording where session_id = '44444444-4444-4444-8444-444444444444'), 0::bigint);
select test.eq('a signed-in person still counts clicks', (select clicks from app.lens_view where session_id = '44444444-4444-4444-8444-444444444444'), 1);
select test.eq('a copy that is not gzip is not kept', (select count(*) from app.lens_recording where session_id = '66666666-6666-4666-8666-666666666666'), 0::bigint);
select test.eq('the channel of the visit is kept', (select channel || ':' || grp from app.lens_session where id = '11111111-1111-4111-8111-111111111111'), 'chatgpt:ai');

set role service_role;
select test.eq('the overview counts AI visits', (select (x ->> 'sessions')::int from jsonb_array_elements(app.lens_read('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_overview', '{"days": 7}') -> 'channels') x where x ->> 'channel' = 'chatgpt'), 1);
select test.eq('the overview names the page with trouble', (app.lens_read('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_overview', '{}') -> 'pages' -> 0 ->> 'path'), '/pricing');
select test.eq('the heat map has the cells', jsonb_array_length(app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_heatmap', '{"path": "/pricing", "device": "desktop"}') -> 'cells') > 0, true);
select test.eq('the heat map gives ten depth bands', jsonb_array_length(app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_heatmap', '{"path": "/pricing", "device": "desktop"}') -> 'depth'), 10);
reset role;
select test.eq('a recording lists its clicks', jsonb_array_length(app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_recording', jsonb_build_object('view', (select view_id from app.lens_recording limit 1))) -> 'clicks'), 3);
set role service_role;
select test.eq('the snapshot of a page is found', (app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_snapshot', '{"path": "/pricing", "device": "phone"}') ->> 'found')::boolean, true);
select test.eq('the live list shows the open tabs', jsonb_array_length(app.lens_read('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_live', '{}') -> 'rows'), 3);
select test.throws('an inactive staff member is refused', $$select app.lens_read('00000000-0000-4000-8000-00000000a003', 'aal2', 'lens_overview', '{}')$$, 'You do not have access');
select test.throws('a role other than Admin or Sales is refused', $$select app.lens_read('00000000-0000-4000-8000-00000000a004', 'aal2', 'lens_overview', '{}')$$, 'You do not have access');
select test.throws('an unknown read is refused', $$select app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal2', 'drop_all', '{}')$$, 'Unknown read');

-- live watching
select test.throws('a signed-in visitor is never watched', $$select app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_watch', '{"session": "44444444-4444-4444-8444-444444444444"}')$$, 'signed in');
select test.throws('a tab Lens never saw cannot be watched', $$select app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_watch', '{"session": "99999999-9999-4999-8999-999999999999"}')$$, 'did not accept analytics');
select test.eq('Sales may watch a live visitor', (app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_watch', '{"session": "11111111-1111-4111-8111-111111111111"}') ->> 'ok')::boolean, true);
select test.eq('the state lists the watched tab', app.lens_state() -> 'watching' ? '11111111-1111-4111-8111-111111111111', true);
select test.eq('the ingest says it is watched', (app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "visitor": "vkey-aaaa-0001", "poll": true, "path": "/pricing"}') ->> 'watch')::boolean, true);
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "visitor": "vkey-aaaa-0001", "live": true, "path": "/pricing", "pos": {"sx": 0, "sy": 200, "cx": 5, "cy": 6}, "z": "H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA="}');
select test.eq('the frame is there with its copy', (app.lens_read('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_frame', '{"session": "11111111-1111-4111-8111-111111111111"}') ->> 'z') is not null, true);
select test.eq('a frame already seen is not sent again', (app.lens_read('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_frame', '{"session": "11111111-1111-4111-8111-111111111111", "since": "1"}') ->> 'z') is null, true);
select app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_unwatch', '{"session": "11111111-1111-4111-8111-111111111111"}');
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "visitor": "vkey-aaaa-0001", "live": true, "path": "/pricing", "pos": {}}');
reset role;
select test.eq('the frame is gone after the watch ends, and a frame nobody watches is not stored', (select count(*) from app.lens_frame), 0::bigint);
select test.eq('the watch start is in the audit log', (select count(*) from app.audit_log where action = 'lens_watch' and actor = '00000000-0000-4000-8000-00000000a002'), 1::bigint);

-- settings: Admins only
set role service_role;
select test.throws('Sales cannot change the settings', $$select app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_settings_set', '{"enabled": false}')$$, 'administrators');
select app.lens_do('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_settings_set', '{"sample_percent": 50, "live_enabled": false}');
select test.eq('an Admin changes the settings', (app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_settings', '{}') ->> 'sample_percent')::int, 50);
select test.throws('with live watching off a watch is refused', $$select app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_watch', '{"session": "11111111-1111-4111-8111-111111111111"}')$$, 'off');
select app.lens_do('00000000-0000-4000-8000-00000000a001', 'aal2', 'lens_settings_set', '{"enabled": false}');
select test.eq('Lens off stores nothing', app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "pv": "88888888-8888-4888-8888-888888888888", "visitor": "vkey-aaaa-0001", "path": "/x", "dev": "desktop"}') ->> 'on', 'false');
reset role;
select test.eq('nothing was stored while off', (select count(*) from app.lens_view where path = '/x'), 0::bigint);

-- housekeeping and grants
update app.lens_view set at = now() - interval '60 days' where path = '/';
update app.lens_setting set enabled = true where id;
set role service_role;
select app.lens_housekeeping();
reset role;
select test.eq('housekeeping removes what is past the keep days', (select count(*) from app.lens_view where path = '/'), 0::bigint);
select test.eq('browser roles reach no Lens function', has_function_privilege('anon', 'app.lens_ingest(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.lens_read(uuid, text, text, jsonb)', 'execute'), false);
select test.eq('browser roles read no Lens table', has_table_privilege('anon', 'app.lens_recording', 'select') or has_table_privilege('authenticated', 'app.lens_session', 'select'), false);
select test.eq('every Lens table has row-level security', (select bool_and(relrowsecurity) from pg_class where relnamespace = 'app'::regnamespace and relname like 'lens\_%' and relkind = 'r'), true);

-- the second step, and the end of a watch in the audit log
set role service_role;
select test.throws('staff without the second step are refused', $$select app.lens_read('00000000-0000-4000-8000-00000000a001', 'aal1', 'lens_overview', '{}')$$, 'second step');
select test.throws('an action without the second step is refused', $$select app.lens_do('00000000-0000-4000-8000-00000000a001', null, 'lens_unwatch', '{"session": "11111111-1111-4111-8111-111111111111"}')$$, 'second step');
reset role;
insert into app.lens_watch (session_id, by_staff, until) values ('11111111-1111-4111-8111-111111111111', '00000000-0000-4000-8000-00000000a002', now() + interval '5 minutes')
  on conflict (session_id) do update set until = excluded.until;
set role service_role;
select app.lens_do('00000000-0000-4000-8000-00000000a002', 'aal2', 'lens_unwatch', '{"session": "11111111-1111-4111-8111-111111111111"}');
reset role;
select test.eq('each end of a watch is in the audit log (this one and the one above)', (select count(*) from app.audit_log where action = 'lens_unwatch' and actor = '00000000-0000-4000-8000-00000000a002'), 2::bigint);

-- a tab id belongs to its first visitor; a strict id check
set role service_role;
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "pv": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "visitor": "vkey-evil-0009", "path": "/stolen", "dev": "desktop", "clicks": [{"k": "c", "x": 1, "y": 1, "sel": "a"}]}');
select app.lens_ingest('{"sid": "11111111-1111-4111-8111-111111111111", "pv": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab", "visitor": "vkey-evil-0009", "path": "/stolen2", "dev": "desktop"}');
select app.lens_ingest('{"sid": "------------------------------------", "pv": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac", "visitor": "vkey-evil-0009", "path": "/dashes", "dev": "desktop"}');
reset role;
select test.eq('another visitor never writes into a tab id it did not start', (select visitor || ' ' || last_path from app.lens_session where id = '11111111-1111-4111-8111-111111111111'), 'vkey-aaaa-0001 /pricing');
select test.eq('another visitor''s views go to a session of its own', (select count(*) from app.lens_view where session_id = '11111111-1111-4111-8111-111111111111' and path like '/stolen%'), 0::bigint);
select test.eq('and its later batches land in that one session', (select count(distinct v.session_id) || ':' || count(*) from app.lens_view v join app.lens_session s on s.id = v.session_id where s.visitor = 'vkey-evil-0009'), '1:2');
select test.eq('an id that is not a UUID is refused', (select count(*) from app.lens_view where path = '/dashes'), 0::bigint);

-- copy caps: 20 an hour a visitor, the megabytes an hour for the site, and the total kept
delete from app.lens_recording where true;
delete from app.rate_limit_hits where key like 'lens%';
set role service_role;
select count(*) from (
  select app.lens_ingest(jsonb_build_object('sid', format('%s-0000-4000-8000-000000000000', lpad(to_hex(1000 + (g / 10)), 8, '0')), 'pv', format('%s-0000-4000-8000-000000000000', lpad(to_hex(5000 + g), 8, '0')),
    'visitor', 'vkey-flood-0010', 'path', '/flood', 'dev', 'desktop', 'z', 'H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA='))
    from generate_series(1, 25) g) q;
reset role;
select test.eq('one visitor keeps at most 20 page copies an hour', (select count(*) from app.lens_recording where path = '/flood'), 20::bigint);
update app.lens_setting set copy_hour_mb = 1 where id;
insert into app.lens_session (id, visitor) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'vkey-big-0011');
insert into app.lens_view (session_id, view_key, path, device) values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', '/big', 'desktop');
insert into app.lens_recording (view_id, session_id, path, device, html)
  select id, session_id, path, device, decode(repeat('1f8b', 600000), 'hex') from app.lens_view where path = '/big';
set role service_role;
select app.lens_ingest('{"sid": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", "pv": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1", "visitor": "vkey-late-0012", "path": "/late", "dev": "desktop", "z": "H4sIADBHJmsC/7PJKMnNsbNJyk+ptLMpsPPItNEvsLPRh/D1wZIAgWAo9CMAAAA="}');
reset role;
select test.eq('past the megabytes an hour no copy is kept', (select count(*) from app.lens_recording where path = '/late'), 0::bigint);
select test.eq('the view itself is still counted', (select count(*) from app.lens_view where path = '/late'), 1::bigint);
update app.lens_setting set copy_hour_mb = 200, copy_total_mb = 1 where id;
update app.lens_recording set at = now() - interval '2 hours' where path = '/big';
set role service_role;
select test.eq('housekeeping deletes the oldest copies past the total', (app.lens_housekeeping() ->> 'copies')::int, 1);
reset role;
select test.eq('the oldest (largest) copy went, the newer ones stay', (select count(*) filter (where path = '/big') || ':' || count(*) filter (where path = '/flood') from app.lens_recording), '0:20');
