-- kit todo-admin (todo-admin.sql.tmpl): an Admin's To do goes to Admins and to the person it was given to.
select test.suite('kit admin to dos');
select test.eq('a To do from before got the role', (select role from app.todo where source = 'ai_spend_alert:before'), 'admin');
insert into app.todo (title, source, role) values ('ta 1', 'bug:x', null), ('ta 2', 'heal_breaker:x', null), ('ta 3', 'ai_spend_stop:x', null), ('ta 4', 'social:x', 'sales'), ('ta 5', 'refund_returned:x', null), ('ta 6', null, null);
select test.eq('an Admin source gets the role, a named role and the rest stay', (select string_agg(coalesce(role, 'none'), ' ' order by title) from app.todo where title like 'ta %'), 'admin admin admin sales none none');
insert into app.staff (id, name, email, role, active) values
  ('7a000000-0000-4000-8000-000000000001', 'Todo Admin', 'todo-admin@example.test', 'admin', true),
  ('7a000000-0000-4000-8000-000000000002', 'Todo Sales', 'todo-sales@example.test', 'sales', true);
select test.eq('with nobody signed in it is hidden', app.todo_seen('admin', null), false);
select set_config('app.staff_id', '7a000000-0000-4000-8000-000000000001', false);
select test.eq('an Admin sees it', app.todo_seen('admin', null), true);
select set_config('app.staff_id', '7a000000-0000-4000-8000-000000000002', false);
select test.eq('Sales does not', app.todo_seen('admin', null), false);
select test.eq('Sales does once it is given to them', app.todo_seen('admin', '7a000000-0000-4000-8000-000000000002'), true);
select test.eq('other To dos stay as they were', app.todo_seen('sales', null) and app.todo_seen(null, null), true);
update app.staff set active = false where id = '7a000000-0000-4000-8000-000000000002';
select test.eq('a person whose access ended sees none', app.todo_seen('admin', '7a000000-0000-4000-8000-000000000002'), false);
select set_config('app.staff_id', '', false);
delete from app.todo where title like 'ta %' or source = 'ai_spend_alert:before';
delete from app.staff where id in ('7a000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000002');
