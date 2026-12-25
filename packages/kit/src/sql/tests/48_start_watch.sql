-- kit start-watch: damage words, "I am here", and one To do with an alert that comes back until somebody takes it.
select test.suite('kit start watch');
select test.ok('damage is seen', app.damage_words('Hi, the lens is cracked on one side') like '%cracked%');
select test.ok('it broke is seen', app.damage_words('Sorry, the handle broke off') is not null);
select test.eq('no damage is not damage', app.damage_words('All good, no damage or scratches. Returned at 5.'), null);
select test.eq('a damage deposit is not damage', app.damage_words('When do I get my damage deposit back?'), null);
select test.eq('a quoted email is not read', app.damage_words(E'Thanks!\nOn Dec 3, 2026, Pat wrote:\n> the frame is cracked'), null);
select test.eq('nothing is nothing', app.damage_words(null), null);
select test.eq('a brand word counts only when given', app.damage_words('There is a stain on the sofa'), null);
select test.ok('a brand word given', app.damage_words('There is a stain on the sofa', 'stain(s|ed)?') is not null);
select test.eq('ordinary words are not damage', (select string_agg(t, ' | ') from unnest(array['That time doesn''t work for us', 'Friday did not work', 'There are no new scratches, dents, or cracks', 'No damage, scratches or dents',
  'I did not damage anything', 'It is not scratched or dented', 'It isn’t damaged', 'Scratch that, make it 6pm', 'We are torn between two dates', E'Thanks\n________________________________\nFrom: Pat\nSent: Monday\nThe frame is cracked',
  E'See below\nFrom: Pat\nSent: Monday\nit broke']) t where app.damage_words(t) is not null), null);
select test.eq('real damage is', (select string_agg(t, ' | ') from unnest(array['The machine doesn’t turn on', 'It’s broken', 'I scratched the side a bit', 'no scratches but the handle is bent', 'it did not work, the battery is leaking', 'Someone dented it']) t where app.damage_words(t) is null), null);
select test.eq('not at the door', (select string_agg(t, ' | ') from unnest(array['I''m here to help', 'I''m here for the weekend next month, can I book?', 'we are outside of town', 'waiting for someone to reply to my email', 'waiting for you to confirm', 'waiting for 2 minutes',
  'no one at the company told me', 'My order arrived']) t where app.says_here(t)), null);
select test.eq('at the door', (select string_agg(t, ' | ') from unnest(array['I’m outside', 'nobody’s here', 'Hi I am here', 'I''m here now, where are you?', 'we''re at the gate', 'just arrived', 'I have arrived', 'waiting outside', 'I''m here and nobody answers']) t where not app.says_here(t)), null);
select test.eq('here', (select string_agg(app.says_here(t)::text, ' ' order by n) from unnest(array['I''m outside', 'nobody is here', 'We are at the door', 'waiting outside 20 min', 'is the drill here?', 'Can I arrive at 5?', null]) with ordinality u (t, n)), 'true true true true false false false');

insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-0000000048f1', 'watch.sam@example.test', 'Sam Watch', 'watchers', false, true),
  ('00000000-0000-4000-8000-0000000048f2', 'robot@agents.invalid', 'Robot', 'watchers', false, true);
insert into app.alert_rule (rule, label, grp, who, tier, topic) values ('t_start', 'Start', 'work', array['watchers'], 'urgent', 'work');
create function pg_temp.sync(p_rows jsonb, p_at text) returns text language sql as $$
  select concat_ws(' ', jsonb_array_length(r -> 'opened'), jsonb_array_length(r -> 'alerted'), r ->> 'closed') from app.watch_sync('t_start', p_rows, p_at::timestamptz) r $$;
create function pg_temp.alerts() returns text language sql as $$
  select count(*) || ' ' || count(*) filter (where read_at is null) from app.alert where code = 't_start' $$;
set role service_role;
select '[{"key": "t:1", "code": "t_start", "title": "Not signed", "detail": "Call them", "url": "/staff/x/1", "every": 10, "max": 3}]' as rows \gset
select test.eq('it opens and alerts', pg_temp.sync(:'rows', '2026-12-01 10:00Z'), '1 1 0');
reset role;
select test.eq('nothing again too soon', pg_temp.sync(:'rows', '2026-12-01 10:05Z'), '0 0 0');
select test.eq('again after ten minutes', pg_temp.sync(:'rows', '2026-12-01 10:10Z'), '0 1 0');
select test.eq('one line unread for a person, no agent', pg_temp.alerts(), '2 1');
select app.watch_sync('t_start', '[{"key": "t:1", "code": "t_start", "title": "Not signed", "detail": "Only the form", "every": 10, "max": 3}]', '2026-12-01 10:15Z');
select test.eq('the words of the To do follow what is still missing', (select detail from app.todo where source = 'watch:t_start:t:1'), 'Only the form');
select test.eq('a third', pg_temp.sync(:'rows', '2026-12-01 10:20Z'), '0 1 0');
select test.eq('and no fourth', pg_temp.sync(:'rows', '2026-12-01 10:30Z'), '0 0 0');
select test.eq('gone: the To do closes and the alert is read', pg_temp.sync('[]', '2026-12-01 10:40Z') || ' ' || pg_temp.alerts(), '0 0 1 3 0');
select test.eq('back: a new To do', pg_temp.sync(:'rows', '2026-12-01 11:00Z'), '1 1 0');
update app.todo set done_at = '2026-12-01 11:01Z' where source = 'watch:t_start:t:1' and done_at is null;
select test.eq('taken by a person: nothing more', pg_temp.sync(:'rows', '2026-12-01 11:30Z'), '0 0 0');
select test.eq('and no second To do', (select count(*)::text from app.todo where source = 'watch:t_start:t:1'), '2');
select test.eq('another kind is left alone', (select app.watch_sync('t_other', '[]', '2026-12-01 12:00Z') ->> 'closed') || (select count(*)::text from app.watch_open where key = 't:1'), '01');
select test.eq('two kinds may use the same key', (select concat_ws(' ', jsonb_array_length(r -> 'opened'), (select count(*) from app.watch_open where key = 't:1')) from app.watch_sync('t_other', '[{"key": "t:1", "code": "none", "title": "Other"}]') r), '1 1');
select test.eq('quiet hours: a To do and no alert', pg_temp.sync('[{"key": "t:2", "code": "t_start", "title": "Later", "url": "//evil.test", "quiet": true}]', '2026-12-01 13:00Z'), '1 0 0');
select test.eq('only an address of this site', (select count(*)::text from app.alert where url like '//%'), '0');
delete from app.alert where code = 't_start';
