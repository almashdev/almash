-- kit glance: a phone gets a card once, a swiped one stays away, two ticks never send the same card, tokens are server only.
select test.suite('kit glance');
-- the rows are read as the owner: row-level security shows the server role none of them outside the functions
create function pg_temp.ended(k text) returns text language sql security definer as $$ select ended from app.glance_card where key = k $$;
create function pg_temp.said(t text) returns text language sql security definer as $$ select key || ' ' || said from app.glance_phone where token = t $$;
create function pg_temp.rows_of(t text) returns bigint language sql security definer as $$
  select (select count(*) from app.glance_phone where token = t) + (select count(*) from app.glance_card where token = t) + (select count(*) from app.glance_send where token = t) $$;
set role service_role;
create function pg_temp.tok(n text) returns text language sql as $$ select rpad(n, 30, 'x') $$;
create function pg_temp.hex(n text) returns text language sql as $$ select md5(n) $$;
create function pg_temp.due(n text) returns jsonb language sql as $$ select x from jsonb_array_elements(app.glance_due(100)) x where x ->> 'token' = pg_temp.tok(n) $$;
create function pg_temp.put(n text, p jsonb default '{}') returns jsonb language sql as $$
  select app.glance_phone_put(jsonb_build_object('who', 'client:1', 'token', pg_temp.tok(n), 'platform', 'ios', 'app', '1.1.0 ios') || p) $$;
create function pg_temp.sent(n text, e text, k text, o text) returns integer language sql as $$
  select app.glance_result(jsonb_build_array(jsonb_build_object('token', pg_temp.tok(n), 'event', e, 'key', k, 'hash', 'said ' || k, 'outcome', o))) $$;

select test.eq('a new phone was given no card', pg_temp.put('a', jsonb_build_object('start', pg_temp.hex('s'))), '{"seen": [], "showing": null}'::jsonb);
select test.eq('an open without a start token keeps the one the phone has', (select (pg_temp.put('a') is not null) and pg_temp.due('a') ->> 'start' = pg_temp.hex('s')), true);
select test.ok('a phone looked at is not due again at once', pg_temp.due('a') is null);
select app.glance_nudge('client:1');
select test.eq('a change makes it due on the next tick, with its version', pg_temp.due('a') ->> 'app', '1.1.0 ios');
select pg_temp.put('b');
select test.ok('a phone that gave no token from Apple is never due', pg_temp.due('b') is null);
select pg_temp.put('c', jsonb_build_object('start', pg_temp.hex('c'), 'platform', 'android'));
select test.ok('an Android phone has no card', pg_temp.due('c') is null);
select pg_temp.put('d', jsonb_build_object('start', pg_temp.hex('d')));
select pg_temp.put('d', '{"draws": false}');
select test.ok('a phone that cannot draw the card gives up its start token', pg_temp.due('d') is null);

-- the server starts a card, the app hands over its token, then the person swipes it away
select pg_temp.sent('a', 'start', 'visit:j1', 'sent');
select test.eq('the app learns which card the server started', pg_temp.put('a'), '{"seen": ["visit:j1"], "showing": "visit:j1"}'::jsonb);
select test.eq('the card is kept', app.glance_card_put(jsonb_build_object('who', 'client:1', 'token', pg_temp.tok('a'), 'key', 'visit:j1', 'activity', 'act-1', 'live', upper(pg_temp.hex('l')))), '{"ok": true}'::jsonb);
select app.glance_nudge('client:1');
select test.eq('its token carries the next update, and what it last said is known', (select jsonb_build_array(x ->> 'activity', x ->> 'key', x ->> 'hash') from pg_temp.due('a') x),
  jsonb_build_array(pg_temp.hex('l'), 'visit:j1', null::text));
select pg_temp.sent('a', 'update', 'visit:j1', 'sent');
select test.eq('an update is remembered', pg_temp.said(pg_temp.tok('a')), 'visit:j1 said visit:j1');
select pg_temp.sent('a', 'update', 'visit:j1', 'retry');
select test.eq('an outage changes nothing', pg_temp.said(pg_temp.tok('a')), 'visit:j1 said visit:j1');
select pg_temp.sent('a', 'update', 'visit:j1', 'gone');
select app.glance_nudge('client:1');
select test.eq('a card Apple no longer knows is over and stays on the list of cards given', (select jsonb_build_array(x -> 'activity', x -> 'key', x -> 'seen') from pg_temp.due('a') x), '[null, null, ["visit:j1"]]'::jsonb);
select test.eq('the reason is kept', pg_temp.ended('visit:j1'), 'swiped');

-- the app starts one itself, sees it gone, and one ends
select app.glance_card_put(jsonb_build_object('who', 'client:1', 'token', pg_temp.tok('a'), 'key', 'job:j2', 'activity', 'act-2'));
select app.glance_card_put(jsonb_build_object('who', 'client:1', 'token', pg_temp.tok('a'), 'over', 'swiped'));
select test.eq('the app says a card was swiped away', pg_temp.ended('job:j2'), 'swiped');
select pg_temp.sent('a', 'start', 'job:j3', 'sent');
select pg_temp.sent('a', 'end', 'job:j3', 'sent');
select test.eq('an ended card is done', pg_temp.ended('job:j3'), 'done');
select pg_temp.sent('a', 'start', 'job:j4', 'refused');
select test.eq('a refused start is not tried again', (pg_temp.put('a') -> 'seen') ? 'job:j4', true);
select test.throws('a card with no identity is refused', format($q$select app.glance_card_put('{"who": "client:1", "token": "%s", "key": "Maria", "activity": "x"}')$q$, pg_temp.tok('a')));
select test.throws('a phone with no token is refused', $q$select app.glance_phone_put('{"who": "client:1", "platform": "ios", "token": "x"}')$q$);

-- another person
select test.eq('someone else cannot touch the card', app.glance_card_put(jsonb_build_object('who', 'client:2', 'token', pg_temp.tok('a'), 'over', 'swiped')), '{"ok": false}'::jsonb);
select test.eq('another person signing in on the phone starts with no cards', pg_temp.put('a', '{"who": "client:2"}') -> 'seen', '[]'::jsonb);
select app.glance_phone_drop('client:1', pg_temp.tok('a'));
select test.eq('only the person on the phone signs it out', pg_temp.rows_of(pg_temp.tok('a')), 1::bigint);
select app.glance_phone_drop(null, pg_temp.tok('a'));
select test.eq('a phone nobody is signed in on is forgotten, its cards and its sends', pg_temp.rows_of(pg_temp.tok('a')), 0::bigint);
reset role;

select app.glance_phone_put(jsonb_build_object('who', 'client:1', 'token', pg_temp.tok('e'), 'platform', 'ios', 'start', pg_temp.hex('e')));
select pg_temp.sent('e', 'start', 'job:j5', 'sent');
update app.glance_phone set activity_at = now() - interval '9 hours', checked_at = null where token = pg_temp.tok('e');
select test.eq('after 8 hours the phone is free for the next card, never the same one', (select jsonb_build_array(x -> 'key', x -> 'seen') from pg_temp.due('e') x), '[null, ["job:j5"]]'::jsonb);
select test.eq('and it says why', pg_temp.ended('job:j5'), 'eight_hours');
select test.eq('browser roles have no grant', has_function_privilege('anon', 'app.glance_due(integer)', 'execute') or has_table_privilege('authenticated', 'app.glance_phone', 'select'), false);
select app.glance_phone_put(jsonb_build_object('who', 'client:9', 'token', pg_temp.tok('many' || n), 'platform', 'ios')) from generate_series(1, 12) n;
select test.eq('a person has ten phones at most', (select count(*) from app.glance_phone where who = 'client:9'), 10::bigint);
select test.eq('the phone just opened is one of them', (select count(*) from app.glance_phone where token = pg_temp.tok('many12')), 1::bigint);
