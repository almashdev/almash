-- 27: the reply watch on the shared line's texts (0028, REQ-108). A text with no staff reply (a text back or an answered
-- call on the same thread) in the window opens one urgent hub To do; the reply closes it. STOP, START, codes and automatic
-- replies (no_reply, set by the webhook) are not watched. Kit template part: packages/kit/src/sql/tests/24_reply_watch.sql.
select test.suite('27 reply watch');

select test.mk_business('rwln');
select test.mk_staff('rw_owner', true);
insert into hub.comms_line (id, e164, label) values ('rw-test', '+15550180000', 'Shared line') on conflict do nothing;
select app.sync_customers('rwln', '[{"id":"r-1","name":"Sam Sample","phone":"+15550180001"}]', 'c');

create function pg_temp.rec(p_ext text, p_channel text, p_dir text, p_number text, p_min int, p_extra jsonb default '{}') returns uuid
language sql as $$
  select (app.comms_record('+15550180000', jsonb_build_object('ext_id', p_ext, 'channel', p_channel, 'direction', p_dir, 'number', p_number,
          'at', now() - make_interval(mins => p_min)) || p_extra) ->> 'thread_id')::uuid $$;
create function pg_temp.thread(p_number text) returns text language sql as $$ select id::text from hub.phone_thread where e164 = p_number $$;
create function pg_temp.todo(p_number text) returns text language sql as $$
  select string_agg(business || ':' || status || ':' || priority, ',') from hub.todo where ext_id = 'hub:reply:text:' || pg_temp.thread(p_number) $$;

set role hub_app;
-- a known customer, an unknown number, a code text, STOP, an automatic reply, and a text answered in time
select pg_temp.rec('RW-1', 'text', 'in', '+15550180001', 30, '{"body": "Can you come Tuesday?"}');
select pg_temp.rec('RW-2', 'text', 'in', '+15550180002', 30, '{"body": "Hello"}');
select pg_temp.rec('RW-3', 'text', 'in', '+15550180003', 30, '{"body": "Your login code is 482913", "no_reply": "code"}');
select pg_temp.rec('RW-4', 'text', 'in', '+15550180004', 30, '{"body": "STOP", "keyword": "stop", "no_reply": "stop"}');
select pg_temp.rec('RW-5', 'text', 'in', '+15550180005', 30, '{"body": "Automatic reply: away", "no_reply": "auto"}');
select pg_temp.rec('RW-6', 'text', 'in', '+15550180006', 30, '{"body": "Is it ready?"}');
select pg_temp.rec('RW-6o', 'text', 'out', '+15550180006', 25, '{"body": "Yes, ready now"}');
select pg_temp.rec('RW-7', 'text', 'in', '+15550180007', 3, '{"body": "Just now"}');
select test.throws('the server role cannot record a reply by hand', 'select app.reply_in(''{"channel": "text", "ref": "x"}'')', 'permission denied');
select test.ok('the watch opens a To do for each text that waited too long', app.reply_watch() >= 2);
select test.eq('and never twice', app.reply_watch(), 0);
reset role;

select test.eq('code, STOP and automatic replies are not watched',
  (select count(*) from app.reply_event where ref in (pg_temp.thread('+15550180003'), pg_temp.thread('+15550180004'), pg_temp.thread('+15550180005'))), 0::bigint);
select test.eq('the webhook''s no_reply is kept on the event', (select string_agg(no_reply, ',' order by ext_id) from hub.comms_event where ext_id in ('RW-3', 'RW-4', 'RW-5')), 'code,stop,auto');
select test.eq('a known customer''s To do goes to their business, urgent', pg_temp.todo('+15550180001'), 'rwln:open:1');
select test.eq('an unknown number''s To do goes to Almash', pg_temp.todo('+15550180002'), 'almash:open:1');
select test.eq('the To do opens the thread', (select url from hub.todo where ext_id = 'hub:reply:text:' || pg_temp.thread('+15550180001')), '/phone?thread=' || pg_temp.thread('+15550180001'));
select test.eq('a text answered in time opens no To do', pg_temp.todo('+15550180006'), null);
select test.eq('a text still inside its window opens no To do', pg_temp.todo('+15550180007'), null);
select test.eq('the reply was a person''s', (select replied_by from app.reply_event where ref = pg_temp.thread('+15550180006')), 'person');

set role hub_app;
-- a text back closes the first; a missed call leaves the second open, an answered call (answered later) closes it
select pg_temp.rec('RW-1o', 'text', 'out', '+15550180001', 0, '{"body": "Tuesday works"}');
select pg_temp.rec('RW-2c', 'call', 'in', '+15550180002', 0, '{"status": "missed"}');
reset role;
select test.eq('a text back closes the To do', pg_temp.todo('+15550180001'), 'rwln:done:1');
select test.eq('a missed call is not a reply', pg_temp.todo('+15550180002'), 'almash:open:1');
set role hub_app;
select pg_temp.rec('RW-2d', 'call', 'out', '+15550180002', 0, '{"status": "ringing"}');
select app.comms_record('+15550180000', jsonb_build_object('ext_id', 'RW-2d', 'channel', 'call', 'direction', 'out', 'number', '+15550180002', 'status', 'answered', 'answered_at', now()));
reset role;
select test.eq('a call answered on the thread closes the To do', pg_temp.todo('+15550180002'), 'almash:done:1');

-- a new text after the reply opens the conversation and, after the window, the same To do again
set role hub_app;
select pg_temp.rec('RW-1b', 'text', 'in', '+15550180001', 0, '{"body": "One more thing"}');
select app.reply_watch();
reset role;
select test.eq('inside the window nothing opens', pg_temp.todo('+15550180001'), 'rwln:done:1');
set role hub_app;
select app.reply_watch(now() + interval '11 minutes');
reset role;
select test.eq('the same To do row is open again', pg_temp.todo('+15550180001'), 'rwln:open:1');

-- the owner's Reply channels page
set role hub_app;
select test.eq('the matrix has the text channel', (select string_agg(x ->> 'channel' || ':' || (x ->> 'window_minutes'), ',') from jsonb_array_elements(app.reply_channel_matrix()) x), 'text:10');
select test.ok('the matrix counts the replies by a person', (select (x ->> 'person_7d')::int >= 3 from jsonb_array_elements(app.reply_channel_matrix()) x));
reset role;
select test.eq('the hooks write hub.todo, not a missing app.todo', to_regclass('app.todo'), null);
select test.eq('the trigger function is not SECURITY DEFINER', (select prosecdef from pg_proc where oid = 'app.reply_watch_row()'::regprocedure), false);

-- a text sent by code (a business through the hub's text route) is no reply; a staff text from the Phone page is
select app.sync_customers('rwln', '[{"id":"r-2","name":"Kim Sample","phone":"+15550180011"}]', 'c2');
set role hub_app;
select pg_temp.rec('RW-8', 'text', 'in', '+15550180011', 30, '{"body": "Is my part in?"}');
select app.comms_text_done((app.comms_text_request('rwln', 'rw-code-key-1', jsonb_build_object('to', '+15550180011', 'from', '+15550180000', 'kind', 'transactional', 'signed_by', 'Sam',
  'text_length', 20, 'body', 'Reminder: pickup is tomorrow', 'about', jsonb_build_object('kind', 'job', 'id', 'j1'))) ->> 'id')::uuid, 'RW-8code', null);
select app.reply_watch();
reset role;
select test.eq('a text sent by code is flagged', (select by_code from hub.comms_event where ext_id = 'RW-8code'), true);
select test.eq('a text sent by code is no reply: the To do stays open', pg_temp.todo('+15550180011'), 'rwln:open:1');
select test.eq('and the message is still unanswered', (select replied_at is null from app.reply_event where ref = pg_temp.thread('+15550180011')), true);
set role hub_app;
select pg_temp.rec('RW-8o', 'text', 'out', '+15550180011', 0, '{"body": "Yes, it is in"}');
reset role;
select test.eq('a text staff wrote closes it', pg_temp.todo('+15550180011'), 'rwln:done:1');

-- a business's feed never overwrites a hub: To do
create temp table rw_ext as select 'hub:reply:text:' || pg_temp.thread('+15550180011') as id;
grant select on rw_ext to hub_app;
set role hub_app;
select app.sync_changes('rwln', jsonb_build_object('todos', jsonb_build_array(
  jsonb_build_object('id', (select id from rw_ext), 'title', 'Overwritten', 'status', 'open'),
  jsonb_build_object('id', 'own-1', 'title', 'A business to do', 'status', 'open'))), 'c3');
reset role;
select test.eq('a business feed leaves a hub: To do alone', pg_temp.todo('+15550180011'), 'rwln:done:1');
select test.eq('and still saves its own To dos', (select count(*) from hub.todo where business = 'rwln' and ext_id = 'own-1'), 1::bigint);
