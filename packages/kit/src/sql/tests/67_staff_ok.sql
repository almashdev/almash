-- kit staff-ok: staff now, or not.
select test.suite('kit staff-ok');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-000000006701', 'staff-ok@example.test', 'Robin Sample', 'sales');
select test.eq('an active person is staff', app.staff_ok('00000000-0000-4000-8000-000000006701'), true);
update app.staff set active = false where id = '00000000-0000-4000-8000-000000006701';
select test.eq('one who left is not', app.staff_ok('00000000-0000-4000-8000-000000006701'), false);
select test.eq('nobody is not', coalesce(app.staff_ok(null), true)::text || app.staff_ok('00000000-0000-4000-8000-000000006702'), 'falsefalse');
select test.eq('only the server asks', has_function_privilege('anon', 'app.staff_ok(uuid)', 'execute')::text || has_function_privilege('authenticated', 'app.staff_ok(uuid)', 'execute') || has_function_privilege('service_role', 'app.staff_ok(uuid)', 'execute'), 'falsefalsetrue');
