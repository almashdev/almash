-- What a business has by the time it applies todo-rules.sql.tmpl: the page and the text of a To do.
alter table app.todo add column if not exists kind text, add column if not exists detail text, add column if not exists url text;
