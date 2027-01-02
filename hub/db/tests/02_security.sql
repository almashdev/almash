-- 02: section 3.4 and 10.7 inside the hub database. The list of functions the server may call is written out here,
-- so adding one is a visible decision.
select test.suite('02 security');

select test.eq('the functions hub_app may execute, exactly',
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and has_function_privilege('hub_app', p.oid, 'execute')),
    'academy_progress,actor_claims,agent_ask,agent_cancel,agent_key_make,agent_op,agent_overview,agent_set_role,agreement_sign,agreement_terms,alert_mark_seen,application_decide,approval_after_action,approval_check,'
    'audit_chain_ok,bootstrap_owner,brand_health,bug_report_create,bug_report_shot_add,bug_report_shot_get,bug_report_update,bug_reports_read,business_save,business_script_save,call_follow_up,call_popup,call_step_done,call_step_due,card_key,card_list,'
    'card_save,careers_apply,careers_feed,comms_ask_done,comms_assign,comms_brand,comms_contact_done,comms_contact_name,comms_contacts_due,comms_contacts_found,comms_contacts_run,comms_counts,comms_door,comms_history,comms_inbox,comms_line_businesses,'
    'comms_line_number,comms_line_save,comms_lines,comms_match_save,comms_note_add,comms_note_tag,comms_record,comms_reply_request,comms_ringing,comms_scripts,comms_staff_off,comms_staff_request,comms_staff_state,comms_text_done,comms_text_request,comms_text_sent,comms_thread,comms_wa_done,comms_wa_due,comms_wa_in,comms_wa_status,customer_authorize,'
    'customer_brand,customer_close,customer_code_request,customer_code_state,customer_code_use,customer_exchange,customer_home,customer_mail_take,customer_session_get,customer_signout,customer_switch,db_schema,'
    'demo_code_try,demo_second_factor,digest_approvals,digest_due,digest_queue,email_suppress,found_answers_save,found_due,found_store,found_tick,goal_save,growth_can,growth_operator_set,growth_post_save,growth_promo_save,growth_read_due,growth_read_store,growth_target_save,growth_tick,growth_view,guide_me_do,'
    'guide_me_report,guide_me_state,health_due,health_save,hire_add,hire_list,hire_make_staff,hire_move,hire_no_show,hire_refer,hire_referral_accept,hire_referral_get,hire_role_options,hire_role_save,hire_role_status,hire_roles,interview_in_site,interview_watch,job_run_record,jobs_watch,jwks,mail_event,mail_watch,meet_event,'
    'meet_guest,meet_join,meet_live,meeting_cancel,meeting_deck_edit,meeting_save,meeting_state,meeting_sweep,membership_end,membership_grant,milestone_save,milestone_text,milestone_tick,missed_call_done,missed_call_due,missed_call_set,missed_call_settings,my_session_end,my_sessions,notify_get,notify_set,offer_due,offer_fail,offer_store,onboarding_kind_set,'
    'onboarding_links_save,onboarding_nudges,onboarding_roster,onboarding_state,outbox_due,outbox_purge,outbox_queue,outbox_result,payment_page_accept,payment_page_save,payment_pages_take,payment_pages_view,people_search,person_call,person_calls,person_calls_close,person_get,person_login_set,person_merge,person_unlink,phone_no_auto_set,portal_activity,'
    'portal_alerts,portal_approvals,portal_audit,portal_audit_check,portal_badges,portal_businesses,portal_earnings,portal_goals,portal_me,portal_money,portal_reports,portal_roles,portal_search,portal_sessions,'
    'portal_staff,portal_team,portal_today,portal_todos,portal_unanswered,portal_waiting,portal_whats_new,portal_work,push_device_drop,push_device_save,push_due,push_result,quo_api_key,quo_api_key_save,quo_line_checked,quo_state,quo_status,quo_webhook_checked,quo_webhook_save,rate_check,'
    'recovery_use,reply_channel_matrix,reply_late_watch,reply_watch,second_factor_reset,second_factor_since,server_alert,server_alert_tell,service_key_add,service_key_for,service_key_lookup,session_get,session_revoke,setting_save,settings,setup_link_use,'
    'signin_finish,signin_start,signing_key_add,signing_key_current,signing_key_retire,signing_key_status,signout,sso_authorize,sso_check,sso_exchange,staff_birthday_set,staff_calls,staff_details_ask,staff_details_get,staff_details_save,staff_invite,staff_phone_set,staff_push_done,staff_push_take,staff_set_status,suggestion_decide,'
    'suggestions_open,sync_approvals,sync_changes,sync_customers,sync_failed,sync_meta,sync_money,sync_plan,team_greet,text_stops_done,text_stops_due,tick_clean,tick_last,tick_ran,todo_after_action,todo_businesses,todo_check,totp_enrol_secret,totp_fail,totp_material,totp_pass,view_drop,'
    'view_save,views_mine,voice_call_event,voice_call_get,voice_call_start,voice_clean,voice_intent_create,voice_intent_get,voice_presence,voice_ring,voice_settings,waiting_businesses,waiting_save,waiting_tick,week_summary,weekly_queue,whatsapp_get,whatsapp_joined,'
    'whatsapp_set,whatsapp_tag');
select test.eq('no function is executable by PUBLIC in app',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')), 0::bigint);
select test.eq('every SECURITY DEFINER function sets search_path',
  (select string_agg(p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.prosecdef and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), null);
select test.eq('the internal helpers (_*) are not callable by the server',
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'app' and p.proname like '\_%' and has_function_privilege('hub_app', p.oid, 'execute')), 0::bigint);

-- audit triggers (6.2: every table except the logs; a new table without one fails here)
select test.eq('the tables without the audit trigger are exactly the listed logs and copies',
  (select string_agg(c.relname, ',' order by c.relname) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'hub' and c.relkind = 'r' and not exists (select 1 from pg_trigger g where g.tgrelid = c.oid and g.tgname = 'audit_row')),
  'activity,alert,alert_seen,approval,audit_log,biz_health,bug_report_shot,calendar_invite,call_step,comms_ask,comms_event,comms_quo_contact,comms_quo_state,comms_text_out,comms_wa_seen,comms_wa_window,count_day,count_now,customer_brand,customer_code,customer_identity,customer_session,customer_sso_code,customer_stop,email_outbox,found_answer,found_check,growth_check,growth_log,growth_week,job_runs,meet_attendance,milestone_count,milestone_hit,missed_call,money_day,page_offer,payment_page,person_call,phone_no_auto,phone_thread_match,push_outbox,sso_code,staff_push,sync_state,text_stop_push,tick_step,todo,voice_call,voice_presence,waiting');
select test.eq('the exempt list names no table that is not a log or copy', (select count(*) from app.audit_exempt), 52::bigint);


-- secrets never reach the log
select test.mk_business('zilly');
select test.mk_staff('secret_keeper');
select test.eq('a staff row in the log carries no password hash or second-factor secret',
  (select count(*) from hub.audit_log where target_kind = 'staff' and (detail::text like '%password_hash%' or detail::text like '%totp_secret%')), 0::bigint);
select test.ok('the staff insert is in the log', exists (select 1 from hub.audit_log where action = 'row_insert' and target_kind = 'staff' and target_id = test.id('staff:secret_keeper')::text));
do $$
declare v_sid uuid := test.mk_session(test.id('staff:secret_keeper')); n0 bigint; n1 bigint;
begin
  select count(*) into n0 from hub.audit_log;
  update hub.session set last_seen_at = now() + interval '1 second' where id = v_sid;
  select count(*) into n1 from hub.audit_log;
  perform test.eq('touching a session''s last_seen_at adds no audit row', n1 - n0, 0::bigint);
end $$;

-- the audit log is append only, also for its owner (it has rows now)
select test.throws('an audit row cannot be changed', 'update hub.audit_log set action = ''x''', 'append only');
select test.throws('an audit row cannot be deleted', 'delete from hub.audit_log', 'append only');
select test.throws('the audit log cannot be truncated', 'truncate hub.audit_log', 'append only');

-- CASL (6.7 rule 1 and 3): the hub stores no consent
select test.eq('no column in the hub holds consent',
  (select count(*) from information_schema.columns where table_schema in ('hub','app') and column_name ilike '%consent%'), 0::bigint);
select test.eq('no card, Stripe or customer password column',
  (select count(*) from information_schema.columns where table_schema = 'hub' and (column_name ~* 'card|stripe|cvc' or (table_name like 'person%' and column_name ilike '%password%'))), 0::bigint);
