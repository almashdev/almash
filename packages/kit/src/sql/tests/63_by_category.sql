-- kit by-category (by-category.sql.tmpl): a kind with nothing to sell is one To do until it has something again (REQ-148).
select test.suite('kit by category');
insert into app.fx_kind values ('hat', 'Hat', 0), ('tee', 'T-shirt', 3);
select test.eq('one To do for the empty kind', app.kind_watch(), '{"opened": 1, "closed": 0}'::jsonb);
select test.eq('it names the kind', (select title from app.todo where source = 'kind_empty:hat' and done_at is null), 'Nothing to sell under "Hat". The site says so until something is added.');
select test.eq('asked again, nothing more', app.kind_watch(), '{"opened": 0, "closed": 0}'::jsonb);
update app.fx_kind set n = 1 where code = 'hat';
select test.eq('something again: it closes', app.kind_watch(), '{"opened": 0, "closed": 1}'::jsonb);
update app.fx_kind set n = 0 where code = 'hat';
select test.eq('empty again within a day: nobody is asked twice', app.kind_watch(), '{"opened": 0, "closed": 0}'::jsonb);
select test.eq('still empty two days later: asked again', app.kind_watch(now() + interval '2 days'), '{"opened": 1, "closed": 0}'::jsonb);
update app.todo set done_at = now() where source = 'kind_empty:hat';
select test.eq('closed by a person: quiet for 30 days', app.kind_watch(now() + interval '20 days'), '{"opened": 0, "closed": 0}'::jsonb);
select test.eq('then asked again', app.kind_watch(now() + interval '33 days'), '{"opened": 1, "closed": 0}'::jsonb);
delete from app.fx_kind where code = 'hat';
select test.eq('a kind that is not sold any more: it closes', app.kind_watch(), '{"opened": 0, "closed": 1}'::jsonb);
select test.eq('visitors cannot call it', has_function_privilege('anon', 'app.kind_watch(timestamptz)', 'execute'), false);
