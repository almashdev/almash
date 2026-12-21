-- kit freshness (REQ-1229): a content date moves only when the content does.
select test.suite('kit freshness');
create table app.fresh_page (id int primary key, title text, body text, content_updated_at timestamptz not null default now(), seen_at timestamptz, attempts int not null default 0);
create trigger fresh_page_touch before insert or update on app.fresh_page for each row execute function app.content_touch('title', 'body');
insert into app.fresh_page (id, title, body, content_updated_at) values (1, 'Old title', 'Old body', now() - interval '200 days');
select test.ok('a new page keeps the date it is given', (select content_updated_at < now() - interval '199 days' from app.fresh_page where id = 1));
update app.fresh_page set seen_at = now(), attempts = 3 where id = 1;
select test.ok('a change to a column that is not content leaves the date', (select content_updated_at < now() - interval '199 days' from app.fresh_page where id = 1));
update app.fresh_page set content_updated_at = now() where id = 1;
select test.ok('a date edited by hand does not move the date', (select content_updated_at < now() - interval '199 days' from app.fresh_page where id = 1));
update app.fresh_page set title = 'Old title' where id = 1;
select test.ok('writing the same words again does not move the date', (select content_updated_at < now() - interval '199 days' from app.fresh_page where id = 1));
update app.fresh_page set body = 'New body from today''s facts' where id = 1;
select test.ok('changed content moves the date to now', (select content_updated_at > now() - interval '1 minute' from app.fresh_page where id = 1));
select test.eq('browser roles may not run the trigger function directly', has_function_privilege('anon', 'app.content_touch()', 'execute'), false);
drop table app.fresh_page;
