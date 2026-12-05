-- 02: the functions the server may call are written out here, so adding one is a visible decision.
select test.suite('02 security');
select test.eq('the functions the server role may execute, exactly',
  (select string_agg(distinct p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.prokind = 'f' and has_function_privilege('alm_app', p.oid, 'execute')),
<<<<<<< HEAD
  'blog_posts,brands_public,bug_report_approvals,bug_report_create,bug_report_decide,bug_report_row,bug_report_shot_add,bug_report_shot_get,bug_report_staff,bug_report_update,bug_reports_read,careers_apply_feed,careers_roles,careers_sync_failed,db_schema,door,email_may_send,email_suppress,enquiry_submit,gsc_connect,gsc_sync_begin,gsc_sync_finish,gsc_token,gsc_token_set,guide_me_do,guide_me_report,guide_me_state,housekeeping,hub_catalog,hub_door,'
  'internal_action,internal_approval_decide,internal_approvals,internal_changes,internal_customer_lookup,internal_customers_changes,internal_lead,internal_list,internal_meta,internal_money_days,internal_order,internal_staff,internal_staff_sync,'
=======
  'blog_posts,brands_public,bug_report_approvals,bug_report_create,bug_report_decide,bug_report_row,bug_report_shot_add,bug_report_shot_get,bug_report_staff,bug_report_update,bug_reports_read,careers_apply_feed,careers_roles,careers_sync_failed,chat_ai_reply,chat_alert,chat_contact,chat_counts,chat_handoff,chat_inbox,chat_link_lead,chat_messages_json,chat_open,chat_poll,chat_staff_do,chat_staff_note,chat_staff_ok,chat_thread,chat_typing,chat_visitor_message,db_schema,door,email_may_send,email_suppress,enquiry_submit,gsc_token,gsc_token_set,guide_me_do,guide_me_report,guide_me_state,housekeeping,hub_catalog,hub_door,'
  'internal_action,internal_approval_decide,internal_approvals,internal_changes,internal_customer_lookup,internal_customers_changes,internal_lead,internal_list,internal_meta,internal_money_days,internal_order,internal_staff,internal_staff_sync,job_chat_auto_close,'
>>>>>>> origin/main
  'job_ran,learn_admin,learn_admin_save,learn_attempt,learn_check_scenes,learn_gate,learn_guide_public,learn_guides,learn_home,learn_is_admin,learn_lesson_seen,learn_role,learn_section,learn_section_status,learn_seed,learn_status,live_bump,may_market,outbox_due,outbox_queue,outbox_result,public_settings,rate_check,rate_limit_purge,relay_origins,relay_record,session_revoke,session_revoked,setting_on,setting_text,'
  'site_alert_set,sso_jti_remember,staff_set_active,staff_sign_in,track,unsubscribe,watchdog');
select test.eq('no function in app or internal_api is executable by PUBLIC, anon or authenticated',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'internal_api') and p.prokind = 'f' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
      or exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE'))), 0::bigint);
select test.eq('every SECURITY DEFINER function sets its search_path',
  (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'internal_api') and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), null);

-- the door
select test.mk_staff('ada', 'admin');
select test.mk_staff('sam', 'staff');
select test.eq('a staff member reads through the door', (app.door(test.id('staff:sam'), 'aal2', 'staff_read', 'whoami'))->>'role', 'staff');
select test.throws('without the second step the door is shut', $$select app.door(test.id('staff:sam'), 'aal1', 'staff_read', 'whoami')$$, 'second step');
select test.throws('a staff role cannot read settings', $$select app.door(test.id('staff:sam'), 'aal2', 'admin_read', 'settings')$$, 'administrators');
select test.throws('a staff role cannot save a setting', $$select app.door(test.id('staff:sam'), 'aal2', 'admin_do', 'setting_save', '{"key":"company_name","value":"X"}')$$, 'administrators');
select test.throws('an unknown person has no access', $$select app.door(test.id('staff:nobody'), 'aal2', 'staff_read', 'whoami')$$, 'do not have access');
select test.throws('a name that is not on the list is never run', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'drop_everything')$$, 'not available');
select app.staff_set_active(test.id('staff:sam'), false);
select test.throws('suspending a person ends access at once', $$select app.door(test.id('staff:sam'), 'aal2', 'staff_read', 'whoami')$$, 'do not have access');
select app.staff_set_active(test.id('staff:sam'), true);

-- settings: admin only, typed, audited
select test.lives('an admin saves a setting', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'setting_save', '{"key":"company_location","value":"Toronto, Ontario"}')$$);
select test.eq('the new value is public', app.public_settings()->>'company_location', 'Toronto, Ontario');
select test.throws('a setting keeps its type', $$select app.door(test.id('staff:ada'), 'aal2', 'admin_do', 'setting_save', '{"key":"ses_daily_cap","value":"lots"}')$$, 'allowed form');
select test.ok('the change is in the audit log with before and after', exists (select 1 from app.audit_log where action = 'setting_save' and subject = 'company_location' and detail->>'to' = 'Toronto, Ontario'));
select test.throws('the audit log cannot be changed', $$update app.audit_log set action = 'x' where true$$, 'cannot be changed');
select test.eq('secret settings are not public', app.public_settings() ? 'email_from', false);

-- sessions and the hub's single-use tokens
select test.eq('a sign-in token is accepted once', app.sso_jti_remember('jti-1', now() + interval '10 minutes'), true);
select test.eq('and refused the second time', app.sso_jti_remember('jti-1', now() + interval '10 minutes'), false);
select app.session_revoke('sid-1', 'test');
select test.eq('a revoked session is known', app.session_revoked('sid-1'), true);
select test.eq('another session is not', app.session_revoked('sid-2'), false);
select app.staff_sign_in('{"id":"00000000-0000-4000-8000-0000000000aa","email":"New.Person@Example.test","name":"New Person","role":"staff","owner":false}');
select test.eq('hub sign-in makes the staff row with the hub role', (select role || '/' || email from app.staff where id = '00000000-0000-4000-8000-0000000000aa'), 'staff/new.person@example.test');

-- kit 0.1.1: fail closed, tighter grants
select test.eq('every SECURITY DEFINER function ends its search_path with pg_temp or is empty',
  (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'internal_api') and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%pg_temp' or c in ('search_path=""', 'search_path='))), null);
select test.throws('the audit log refuses TRUNCATE', $$truncate app.audit_log$$, 'cannot be changed');
select test.eq('the rate limit really limits: the fourth call in the window is refused', (select array_agg(app.rate_check('test:limit', 3, '1 hour') order by i) from generate_series(1, 4) i), array[true, true, true, false]);
