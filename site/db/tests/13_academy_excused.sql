-- A new academy section never closes the portal to staff who had finished (migration 0028, the kit's learn-new-section template).
-- Last on purpose: it puts its own small academy in place of the site's.
select test.suite('13 academy excused');
select test.eq('the site''s own academy has the hub sections', (select string_agg(p.code || ':' || s.slug, ' ' order by p.code, ps.sort) from app.academy_path_section ps
  join app.academy_path p on p.code = ps.path_code join app.academy_section s on s.id = ps.section_id where s.slug in ('your-day-in-the-hub', 'running-the-hub')),
  'admin:your-day-in-the-hub admin:running-the-hub staff:your-day-in-the-hub');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000013a1', 'done@example.test', 'Done Person', 'staff', false, true),
  ('00000000-0000-4000-8000-0000000013a2', 'half@example.test', 'Half Person', 'staff', false, true);
create function pg_temp.seed(p_sections jsonb) returns jsonb language sql as $$
  select app.learn_seed(jsonb_build_object('academy', jsonb_build_object(
    'paths', jsonb_build_array(jsonb_build_object('code', 'staff', 'title', 'Staff', 'roles', '["staff"]'::jsonb, 'sections', p_sections)),
    'sections', (select jsonb_agg(jsonb_build_object('slug', s, 'title', s, 'lessons', '[]'::jsonb, 'questions',
      (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))) from unnest(array['t-one', 't-two', 't-new']) s)))) $$;
create function pg_temp.blocked(p text) returns text language sql as $$ select app.learn_gate(('00000000-0000-4000-8000-0000000013' || p)::uuid) ->> 'blocked' $$;
create function pg_temp.pass(p text, p_slug text) returns text language sql as $$ select app.learn_attempt(('00000000-0000-4000-8000-0000000013' || p)::uuid, p_slug, '{"answers": [0, 0, 0, 0, 0]}') ->> 'passed' $$;
select pg_temp.seed('["t-one", "t-two"]');
update app.learn_setting set gate = true where id;
select pg_temp.pass('a1', 't-one'), pg_temp.pass('a1', 't-two'), pg_temp.pass('a2', 't-one');
select test.eq('before: the finished person is in, the other is held', pg_temp.blocked('a1') || ' ' || pg_temp.blocked('a2'), 'false true');
select pg_temp.seed('["t-one", "t-two", "t-new"]');
select test.eq('a new section keeps the finished person in', pg_temp.blocked('a1'), 'false');
select test.eq('and is there for them to take', (select s ->> 'status' from jsonb_array_elements(app.learn_home('00000000-0000-4000-8000-0000000013a1') #> '{paths,0,sections}') s where s ->> 'slug' = 't-new'), 'open');
select pg_temp.pass('a2', 't-two');
select test.eq('the person who had not finished must pass it', pg_temp.blocked('a2'), 'true');
select pg_temp.pass('a2', 't-new');
select test.eq('and is in once they do', pg_temp.blocked('a2'), 'false');
select test.eq('the table is reached through functions only', concat_ws(' ', has_table_privilege('service_role', 'app.academy_excused', 'select'), has_table_privilege('anon', 'app.academy_excused', 'select')), 'f f');
update app.learn_setting set gate = false where id;
