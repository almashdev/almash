-- kit reply-watch: a message with no reply in the window opens one To do; a reply closes it; the matrix counts who answered.
select test.suite('kit reply watch');
insert into app.reply_channel (channel, label, sort) values ('sms', 'Text', 1), ('chat', 'Live chat', 2);
insert into app.reply_channel (channel, label, sort, enabled) values ('email', 'Email', 3, false) on conflict (channel) do update set sort = excluded.sort, enabled = excluded.enabled;
set role service_role;
select app.reply_in('{"channel": "sms", "ref": "m1", "at": "2026-03-02T10:00:00Z"}');
select app.reply_in('{"channel": "sms", "ref": "m1", "at": "2026-03-02T10:00:00Z"}');
select app.reply_in('{"channel": "sms", "ref": "m2", "at": "2026-03-02T10:00:00Z"}');
select app.reply_in('{"channel": "chat", "ref": "c1", "at": "2026-03-02T10:00:00Z"}');
select app.reply_in('{"channel": "email", "ref": "e1", "at": "2026-03-02T10:00:00Z"}');
select app.reply_in('{"channel": "nope", "ref": "x"}');
select app.reply_out('{"channel": "sms", "ref": "m2", "by": "code", "at": "2026-03-02T10:00:20Z"}');
select app.reply_out('{"channel": "chat", "ref": "c1", "by": "robot"}');
reset role;
select test.eq('the same message is one row', (select count(*) from app.reply_event where channel = 'sms'), 2::bigint);
select test.eq('an unknown channel is dropped, not an error', (select count(*) from app.reply_event where channel = 'nope'), 0::bigint);
select test.eq('a bad reply kind leaves the message open', (select replied_at is null from app.reply_event where ref = 'c1'), true);
set role service_role;
select test.eq('inside the window nothing is late', (select count(*) from app.reply_unanswered('2026-03-02T10:05:00Z')), 0::bigint);
select test.eq('after the window the open messages of enabled channels are late', (select count(*) from app.reply_unanswered('2026-03-02T10:11:00Z')), 2::bigint);
select test.eq('the watch opens one To do for each', app.reply_watch('2026-03-02T10:11:00Z'), 2);
select test.eq('the watch does not repeat itself', app.reply_watch('2026-03-02T10:30:00Z'), 0);
select test.eq('the matrix counts the code reply', (select (x ->> 'code_7d')::int from jsonb_array_elements(app.reply_channel_matrix('2026-03-03T10:00:00Z')) x where x ->> 'channel' = 'sms'), 1);
reset role;
select test.eq('two To do rows were opened', (select count(*) from app.todo where source like 'reply_unanswered:%'), 2::bigint);
select test.eq('browser roles have no grant', has_function_privilege('anon', 'app.reply_watch(timestamptz)', 'execute') or has_table_privilege('authenticated', 'app.reply_event', 'select'), false);
-- 0.37.0: a conversation ref opens again on a new message after a reply; the trigger a brand configures
select app.reply_in('{"channel": "sms", "ref": "m2", "at": "2026-03-02T10:20:00Z"}');
select test.eq('a new message on an answered conversation opens it again', (select replied_at is null and received_at = '2026-03-02T10:20:00Z' from app.reply_event where ref = 'm2'), true);
select app.reply_in('{"channel": "sms", "ref": "m2", "at": "2026-03-02T10:25:00Z"}');
select test.eq('a second message on an open conversation keeps the first time', (select received_at = '2026-03-02T10:20:00Z' from app.reply_event where ref = 'm2'), true);
create table pg_temp.msg (id bigint generated always as identity, conv text, sender text, staff_id text, meta jsonb not null default '{}', at timestamptz not null);
create trigger rw after insert on pg_temp.msg for each row execute function app.reply_watch_row('chat', 'conv', 'sender', 'visitor', 'system', 'ai', 'staff,out', 'staff_id', 'at');
insert into pg_temp.msg (conv, sender, at) values ('t1', 'visitor', '2026-03-04T09:00:00Z'), ('t2', 'visitor', '2026-03-04T09:00:00Z'), ('t3', 'visitor', '2026-03-04T09:00:00Z'), ('t4', 'visitor', '2026-03-04T09:00:00Z');
insert into pg_temp.msg (conv, sender, staff_id, at) values ('t1', 'staff', 's1', '2026-03-04T09:02:00Z');
insert into pg_temp.msg (conv, sender, at) values ('t2', 'ai', '2026-03-04T09:01:00Z'), ('t3', 'out', '2026-03-04T09:01:00Z');
insert into pg_temp.msg (conv, sender, staff_id, meta, at) values ('t4', 'staff', 's1', '{"staff_only": true}', '2026-03-04T09:01:00Z');
select test.eq('the trigger records who answered', (select string_agg(ref || '=' || coalesce(replied_by, 'open'), ' ' order by ref) from app.reply_event where ref like 't_'), 't1=person t2=assistant t3=code t4=open');
select test.eq('an internal note is not a reply', (select count(*) from app.reply_unanswered('2026-03-04T09:30:00Z') where ref = 't4'), 1::bigint);
-- 0.37.1: a hand-off line ("a person will reply") never closes the message
insert into pg_temp.msg (conv, sender, at) values ('t5', 'visitor', '2026-03-05T09:00:00Z'), ('t6', 'visitor', '2026-03-05T09:00:00Z');
insert into pg_temp.msg (conv, sender, meta, at) values ('t5', 'ai', '{"handoff": true}', '2026-03-05T09:00:05Z');
create table pg_temp.msg2 (conv text, sender text, source text, at timestamptz not null);
create trigger rw2 after insert on pg_temp.msg2 for each row execute function app.reply_watch_row('chat', 'conv', 'sender', 'visitor', '', 'bot', 'staff', '', 'at', 'source', 'handoff,rule');
insert into pg_temp.msg2 values ('t7', 'visitor', null, '2026-03-05T09:00:00Z'), ('t7', 'bot', 'handoff', '2026-03-05T09:00:05Z'), ('t8', 'visitor', null, '2026-03-05T09:00:00Z'), ('t8', 'bot', 'faq', '2026-03-05T09:00:05Z');
select test.eq('hand-off lines leave the message open, a real answer closes it', (select string_agg(ref || '=' || coalesce(replied_by, 'open'), ' ' order by ref) from app.reply_event where ref in ('t5', 't7', 't8')), 't5=open t7=open t8=assistant');
-- an automatic answer, then a tap on "Talk to a person": the conversation waits again from the tap
insert into pg_temp.msg (conv, sender, at) values ('t9', 'visitor', '2026-03-05T09:00:00Z');
insert into pg_temp.msg (conv, sender, at) values ('t9', 'ai', '2026-03-05T09:00:05Z');
insert into pg_temp.msg (conv, sender, meta, at) values ('t9', 'ai', '{"handoff": true}', '2026-03-05T09:03:00Z');
select test.eq('a visitor who asks for a person after an automatic answer waits again', (select replied_at is null and received_at = '2026-03-05T09:03:00Z' from app.reply_event where ref = 't9'), true);
insert into pg_temp.msg2 values ('t8', 'bot', 'handoff', '2026-03-05T09:03:00Z');
select test.eq('the same where the hand-off is a source, not a meta key', (select replied_at is null and received_at = '2026-03-05T09:03:00Z' from app.reply_event where ref = 't8'), true);
-- 0.39.0: the To do hooks. A reply after the watch opened a To do closes it; a reply before it leaves no To do.
select app.reply_in('{"channel": "sms", "ref": "h1", "at": "2026-03-06T09:00:00Z"}');
select app.reply_watch('2026-03-06T09:30:00Z');
select test.eq('the open hook writes the To do', (select count(*) from app.todo where source = 'reply_unanswered:sms:h1' and done_at is null), 1::bigint);
select app.reply_out('{"channel": "sms", "ref": "h1", "by": "person", "at": "2026-03-06T09:40:00Z"}');
select test.eq('the reply closes the To do', (select count(*) from app.todo where source = 'reply_unanswered:sms:h1' and done_at is not null), 1::bigint);
select test.eq('the hooks are not for browser roles', has_function_privilege('anon', 'app.reply_todo_open(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.reply_todo_close(jsonb)', 'execute'), false);

-- 0.39.0: a reply closes only messages received at or before the reply time
select app.reply_in('{"channel": "sms", "ref": "late1", "at": "2026-03-05T10:10:00Z"}');
select app.reply_out('{"channel": "sms", "ref": "late1", "by": "person", "at": "2026-03-05T10:05:00Z"}');
select test.eq('a reply from before the message does not close it', (select replied_at is null from app.reply_event where ref = 'late1'), true);
select app.reply_out('{"channel": "sms", "ref": "late1", "by": "person", "at": "2026-03-05T10:10:00Z"}');
select test.eq('a reply at the message time closes it', (select replied_by from app.reply_event where ref = 'late1'), 'person');
