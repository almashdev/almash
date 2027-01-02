-- 03: the internal_api views return exactly the documented columns (hub spec 7.3), and the lists page by keyset.
select test.suite('03 internal api');
create function pg_temp.cols(p_view text) returns text language sql as $$
  select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'internal_api' and table_name = p_view $$;
select test.eq('todos columns', pg_temp.cols('todos'), 'id,kind,title,detail,priority,due_at,role,assignee_staff_id,status,url,opened_at,closed_at');
select test.eq('alerts columns', pg_temp.cols('alerts'), 'id,severity,title,detail,role,url,raised_at,cleared_at');
select test.eq('activity columns', pg_temp.cols('activity'), 'id,at,actor_staff_id,actor_label,verb,object_kind,object_id,summary,url');
select test.eq('leads columns', pg_temp.cols('leads'), 'id,created_at,status,source,name,has_email,has_phone,assignee_staff_id,last_contact_at,next_step,value_cents,currency,customer_id,url');
select test.eq('orders columns', pg_temp.cols('orders'), 'id,kind,number,status,status_group,placed_at,starts_at,ends_at,customer_id,customer_name,total_cents,paid_cents,balance_cents,currency,assignee_staff_id,url');
select test.eq('customers columns', pg_temp.cols('customers'), 'id,kind,name,email,email_verified,phone,phone_verified,updated_at,deleted');
select test.eq('staff columns', pg_temp.cols('staff'), 'staff_id,role,functions,last_active_at,open_todos,on_shift');
select test.eq('money_days columns', pg_temp.cols('money_days'), 'day,currency,gross_cents,refunds_cents,fees_cents,net_cents,payouts_cents,outstanding_cents,orders_count,average_order_cents,by_method');

select app.enquiry_submit(jsonb_build_object('name', 'Person ' || i, 'email', 'p' || i || '@example.test', 'phone', '+1555010' || lpad(i::text, 4, '0'), 'message', 'Hello')) from generate_series(1, 5) i;
select test.eq('a page holds limit + 1 rows so the caller knows there is more', jsonb_array_length(app.internal_list('leads', 2, null, null)), 3);
select test.eq('the next page starts after the cursor',
  (select app.internal_list('leads', 2, (x->>'created_at')::timestamptz, x->>'id')->0->>'id' from (select app.internal_list('leads', 2, null, null)->1 as x) q),
  (select app.internal_list('leads', 5, null, null)->2->>'id'));
select test.eq('the status filter narrows the list', jsonb_array_length(app.internal_list('leads', 50, null, null, '{"status":"won"}')), 0);
select test.throws('an unknown list is refused', $$select app.internal_list('pg_authid', 5, null, null)$$, 'Unknown list');
select test.eq('lead rows carry no contact details', (select count(*) from jsonb_array_elements(app.internal_list('leads', 50, null, null)) r where r ? 'email' or r ? 'phone' or r::text like '%@example.test%'), 0::bigint);
select test.eq('activity summaries carry no email address or phone number',
  (select count(*) from internal_api.activity where summary ~ '@' or summary ~ '\d{3}[\s.-]?\d{3}[\s.-]?\d{4}'), 0::bigint);
select test.eq('to-do titles carry no email address or phone number', (select count(*) from internal_api.todos where title ~ '@' or title ~ '\d{7,}'), 0::bigint);
select test.eq('orders use the five status groups', (select count(*) from internal_api.orders where status_group not in ('new', 'active', 'waiting', 'done', 'cancelled')), 0::bigint);
select test.eq('the first changes call returns every open to-do', jsonb_array_length(app.internal_changes(null)->'todos'), 5);
select test.eq('a later call returns only what changed since', jsonb_array_length(app.internal_changes(now() + interval '1 second')->'todos'), 0);
select test.eq('the counts are there', (app.internal_changes(null)->'counts'->>'unanswered')::int, 5);
select test.eq('meta names the enquiry as the work item', app.internal_meta()->'order_kinds'->>0, 'enquiry');

-- the shared line's caller lookup (inventory 10b): the documented fields plus the items list; null when the number is not ours
select test.eq('a known number is found with its open item', (app.internal_customer_lookup('{"phone":"+15550100003"}')->'items'->0->>'open')::boolean, true);
select test.eq('consent in the lookup is per channel and none by default', app.internal_customer_lookup('{"phone":"+15550100003"}')->'consent'->>'text', 'none');
select test.eq('an unknown number is not ours', app.internal_customer_lookup('{"phone":"+15550109999"}'), null);

-- hub actions: through the door as the person, once per key
select test.mk_staff('hana', 'staff');
create temp table t_lead as select (app.internal_list('leads', 1, null, null)->0->>'id')::uuid as id;
grant select on t_lead to public;
select test.eq('a hub action runs once', (app.internal_action(test.id('staff:hana'), 'key-1', 'req-1', jsonb_build_object('action', 'lead.status', 'target', jsonb_build_object('kind', 'lead', 'id', (select id from t_lead)), 'params', '{"status":"contacted"}'::jsonb)))->>'ok', 'true');
select test.eq('the same key replays the first answer and changes nothing',
  (app.internal_action(test.id('staff:hana'), 'key-1', 'req-2', jsonb_build_object('action', 'lead.status', 'target', jsonb_build_object('kind', 'lead', 'id', (select id from t_lead)), 'params', '{"status":"lost"}'::jsonb)))->'result'->>'status', 'contacted');
select test.eq('the lead kept the first status', (select status from app.lead where id = (select id from t_lead)), 'contacted');
select test.ok('the action is audited with via hub and the request id', exists (select 1 from app.audit_log where action = 'hub_action' and detail->>'via' = 'hub' and detail->>'request_id' = 'req-1'));
select test.throws('a person who is not staff here cannot act', format($$select app.internal_action(%L, 'key-2', 'r', '{"action":"lead.note","target":{"kind":"lead","id":"%s"},"params":{"text":"x"}}')$$, test.id('staff:stranger'), (select id from t_lead)), 'do not have access');
select test.throws('an unknown action is not supported', format($$select app.internal_action(%L, 'key-3', 'r', '{"action":"refund.issue","target":{"kind":"lead","id":"%s"},"params":{}}')$$, test.id('staff:hana'), (select id from t_lead)), 'not supported');
select test.throws('snooze is at most 7 days', format($$select app.todo_snooze(%L, now() + interval '8 days')$$, (select id from app.todo limit 1)), '7 days');
select test.throws('a reply to-do cannot be closed while the enquiry is still new', format($$select app.todo_close(%L, null)$$, (select t.id from app.todo t join app.lead l on l.id = t.lead_id where l.status = 'new' limit 1)), 'closes by itself');

-- the hub ends a person
select app.internal_staff_sync(jsonb_build_object('staff_id', test.id('staff:hana'), 'status', 'ended', 'mv', 7));
select test.eq('ended staff are switched off', (select active from app.staff where id = test.id('staff:hana')), false);
select test.ok('their sessions end with them', app.staff_session_ended('any', test.id('staff:hana'), now() - interval '1 second'));
select app.internal_staff_sync(jsonb_build_object('staff_id', test.id('staff:hana'), 'email', 'hana@example.test', 'name', 'Hana', 'role', 'staff', 'status', 'active', 'mv', 6));
select test.eq('an older message does not bring them back', (select active from app.staff where id = test.id('staff:hana')), false);
select app.internal_staff_sync(jsonb_build_object('staff_id', test.id('staff:hana'), 'email', 'hana@example.test', 'name', 'Hana', 'role', 'finance', 'status', 'active', 'mv', 8));
select test.eq('a role this site does not have opens nothing', (select active from app.staff where id = test.id('staff:hana')), false);
select test.eq('a sign-in that was under way when they were ended is refused', app.staff_sign_in(jsonb_build_object('id', test.id('staff:hana'), 'email', 'hana@example.test', 'name', 'Hana', 'role', 'staff', 'mv', 6))->>'refused', 'true');
select app.internal_staff_sync(jsonb_build_object('staff_id', test.id('staff:new'), 'email', 'new@example.test', 'role', 'staff', 'status', 'ended', 'mv', 3));
select test.eq('also for somebody who never signed in before', app.staff_sign_in(jsonb_build_object('id', test.id('staff:new'), 'email', 'new@example.test', 'name', 'New', 'role', 'staff', 'mv', 2))->>'refused', 'true');
select test.eq('a later membership signs in', app.staff_sign_in(jsonb_build_object('id', test.id('staff:new'), 'email', 'new@example.test', 'name', 'New', 'role', 'staff', 'mv', 4))->>'role', 'staff');
select app.internal_staff_sync(jsonb_build_object('staff_id', test.id('staff:hana'), 'email', 'hana@example.test', 'name', 'Hana', 'role', 'staff', 'status', 'active', 'mv', 9));
select test.eq('a newer message lets them back in', (select active from app.staff where id = test.id('staff:hana')), true);
update app.staff set sessions_from = now() - interval '2 hours' where id = test.id('staff:hana');
select app.staff_sessions_end(test.id('staff:hana'), now() - interval '1 hour');
select test.ok('a new authenticator ends the sessions from before it', app.staff_session_ended('any', test.id('staff:hana'), now() - interval '61 minutes'));
select test.ok('a session from after it stays', not app.staff_session_ended('any', test.id('staff:hana'), now() - interval '59 minutes'));
select test.ok('and the person stays staff', (select active from app.staff where id = test.id('staff:hana')));
select app.staff_sessions_end(test.id('staff:hana'), now() - interval '3 hours');
select test.ok('the same message sent again later brings no ended session back', app.staff_session_ended('any', test.id('staff:hana'), now() - interval '61 minutes'));
