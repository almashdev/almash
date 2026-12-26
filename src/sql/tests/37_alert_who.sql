-- kit alert marks: one person's visit, chat, form and booking share a mark; a shared browser and a list page join nobody.
select test.suite('kit alert who');
insert into app.lead (id, name, email, phone, visitor) values ('00000000-0000-4000-8000-0000000f0011', 'Ann', 'Ann@Example.test', '+1 555 010 0111', 'browser-1'), ('00000000-0000-4000-8000-0000000f0012', 'Ann', 'ann@example.test ', null, null),
  ('00000000-0000-4000-8000-0000000f0013', 'Bo', null, '(555) 010-0111', null), ('00000000-0000-4000-8000-0000000f0014', 'Cy', 'cy@example.test', null, 'shared'), ('00000000-0000-4000-8000-0000000f0015', 'Di', 'di@example.test', null, 'shared');
create function pg_temp.w(p text) returns text[] language sql as $$ select app.alert_who('/staff/' || p) $$;
select test.eq('by browser: a visit and a form', pg_temp.w('visitors?v=browser-1') && pg_temp.w('leads/00000000-0000-4000-8000-0000000f0011'), true);
select test.eq('by email, whatever the case', pg_temp.w('leads/00000000-0000-4000-8000-0000000f0011') && pg_temp.w('leads/00000000-0000-4000-8000-0000000f0012'), true);
select test.eq('by phone, however it is written', pg_temp.w('leads/00000000-0000-4000-8000-0000000f0011') && pg_temp.w('leads/00000000-0000-4000-8000-0000000f0013'), true);
select test.eq('a browser two people used joins nobody', pg_temp.w('leads/00000000-0000-4000-8000-0000000f0014') && pg_temp.w('leads/00000000-0000-4000-8000-0000000f0015'), false);
select test.eq('a list page is about nobody', pg_temp.w('leads') is null, true);
select test.eq('a mark is never the address itself', array_to_string(pg_temp.w('leads/00000000-0000-4000-8000-0000000f0011'), ',') ~* 'ann|555|browser', false);
select test.eq('a visitor or a signed-in person never calls it', (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x, unnest(array['app.alert_who(text)', 'app.alert_about(text)']) f), false);
delete from app.lead where id::text like '00000000-0000-4000-8000-0000000f00%';
