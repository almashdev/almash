-- kit reply-words-all (reply-words-all.sql.tmpl): the To do of a waiting chat holds the last three messages, and always the newest (REQ-141).
select test.suite('kit reply words all');
insert into app.reply_channel (channel, label, sort) values ('chat', 'Live chat', 2) on conflict (channel) do update set enabled = true;
insert into app.chat_conversation (id) values ('00000000-0000-4000-8000-0000000141c2');
create function pg_temp.says(p_body text) returns text language plpgsql as $$ begin
  insert into app.chat_message (conversation_id, sender, body) values ('00000000-0000-4000-8000-0000000141c2', 'visitor', p_body);
  perform app.reply_todo_words();
  return (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c2' and done_at is null);
end $$;
insert into app.chat_message (conversation_id, sender, body) values ('00000000-0000-4000-8000-0000000141c2', 'visitor', repeat('long ', 50) || 'end');
select app.reply_in('{"channel": "chat", "ref": "00000000-0000-4000-8000-0000000141c2"}');
update app.reply_event set received_at = now() - interval '3 hours', replied_at = null, alerted = false where ref = '00000000-0000-4000-8000-0000000141c2';
select app.reply_watch(); select app.reply_todo_words();
select test.ok('one long message alone is whole', (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000141c2' and done_at is null) ~ '^They wrote: long .*end$');
select pg_temp.says(repeat('second ', 60));
select test.ok('two long earlier messages do not cut the newest away', pg_temp.says('Is it open today?') ~ '^They wrote: long .* / second .* / Is it open today\?$');
select test.ok('"hello?" does not hide the question', pg_temp.says('hello?') ~ ' / Is it open today\? / hello\?$');
select test.eq('the last three only, oldest first', pg_temp.says('Anyone?'), 'They wrote: Is it open today? / hello? / Anyone?');
select test.eq('nothing is written again without a change', app.reply_todo_words(), 0);
select test.eq('visitors cannot call it', has_function_privilege('anon', 'app.reply_todo_words()', 'execute'), false);
