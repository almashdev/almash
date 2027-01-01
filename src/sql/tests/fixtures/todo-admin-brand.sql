-- What a business has by the time it applies todo-admin.sql.tmpl: its own role and person columns on app.todo.
alter table app.todo add column role text, add column assignee uuid;
insert into app.todo (title, source) values ('An AI spend note from before', 'ai_spend_alert:before');
