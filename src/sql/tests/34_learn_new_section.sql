-- kit learn-new-section (learn-new-section.sql.tmpl): a new academy section never closes the portal to staff who had finished.
select test.suite('kit learn new section');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000034a1', 'done@example.test', 'Done Person', 'ns_sales', false, true),
  ('00000000-0000-4000-8000-0000000034a2', 'half@example.test', 'Half Person', 'ns_sales', false, true),
  ('00000000-0000-4000-8000-0000000034a3', 'none@example.test', 'No Path', 'ns_crew', false, true);
create function pg_temp.seed(p_sales jsonb, p_crew jsonb) returns jsonb language sql as $$
  select app.learn_seed(jsonb_build_object('academy', jsonb_build_object(
    'paths', jsonb_build_array(jsonb_build_object('code', 'ns_sales', 'title', 'Sales', 'roles', '["ns_sales"]'::jsonb, 'sections', p_sales))
      || case when p_crew is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('code', 'ns_crew', 'title', 'Crew', 'roles', '["ns_crew"]'::jsonb, 'sections', p_crew)) end,
    'sections', (select jsonb_agg(jsonb_build_object('slug', s, 'title', s, 'lessons', '[]'::jsonb, 'questions',
      (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))) from unnest(array['ns-one', 'ns-two', 'ns-new', 'ns-late']) s)))) $$;
create function pg_temp.blocked(p text) returns text language sql as $$ select app.learn_gate(('00000000-0000-4000-8000-0000000034' || p)::uuid) ->> 'blocked' $$;
create function pg_temp.pass(p text, p_slug text) returns text language sql as $$ select app.learn_attempt(('00000000-0000-4000-8000-0000000034' || p)::uuid, p_slug, '{"answers": [0, 0, 0, 0, 0]}') ->> 'passed' $$;
select pg_temp.seed('["ns-one", "ns-two"]', null);
update app.learn_setting set gate = true;
select pg_temp.pass('a1', 'ns-one'), pg_temp.pass('a1', 'ns-two'), pg_temp.pass('a2', 'ns-one');
select test.eq('before: finished is open, half is held', pg_temp.blocked('a1') || ' ' || pg_temp.blocked('a2'), 'false true');
select pg_temp.seed('["ns-one", "ns-new", "ns-two"]', '["ns-one"]');
select test.eq('a new section keeps the finished person open', pg_temp.blocked('a1'), 'false');
select test.eq('the person who had not finished must pass it', pg_temp.pass('a2', 'ns-new') || ' ' || pg_temp.blocked('a2'), 'true true');
select test.eq('a role whose first path is new must take it', pg_temp.blocked('a3'), 'true');
select test.eq('the new section is there to take', (select s ->> 'status' from jsonb_array_elements(app.learn_home('00000000-0000-4000-8000-0000000034a1') #> '{paths,0,sections}') s where s ->> 'slug' = 'ns-new'), 'open');
select pg_temp.seed('["ns-one", "ns-new", "ns-two", "ns-late"]', '["ns-one"]');
select test.eq('and a second one later keeps them open too', pg_temp.blocked('a1'), 'false');
select test.eq('only what was new is excused', (select count(*) from app.academy_excused), 2::bigint);
update app.staff set role = 'ns_crew' where id = '00000000-0000-4000-8000-0000000034a1';
delete from app.academy_attempt where staff_id = '00000000-0000-4000-8000-0000000034a1' and section_id = (select id from app.academy_section where slug = 'ns-one');
select test.eq('another role is asked for its own sections', pg_temp.blocked('a1'), 'true');
update app.learn_setting set gate = false;
select test.eq('the server role reads it, nobody writes it', concat_ws(' ', has_table_privilege('service_role', 'app.academy_excused', 'select'), has_table_privilege('service_role', 'app.academy_excused', 'insert'), has_table_privilege('anon', 'app.academy_excused', 'select')), 't f f');
