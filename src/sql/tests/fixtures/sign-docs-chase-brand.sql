-- the function a business writes (tests/86_sign_docs_chase.sql)
create function app.sign_doc_todo_over(p_id uuid, p_title text) returns void language sql security definer set search_path = app, pg_temp as $$ insert into app.fx_sign_log (doc_id, what) values (p_id, 'over: ' || p_title) $$;
