-- 0021: the applicant and the new hire hear back (REQ-035). Before this, moving a candidate to offer, declined or
-- withdrawn emailed nobody, and hiring someone sent no welcome. Same mail helper as the interview invites (0017).
-- The live function text is patched (0014 already changed hire_make_staff), never redefined from 0002.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.hire_move(uuid, uuid, text, text, int, text, timestamptz)'::regprocedure,
  $o$  if nullif(trim(p_note), '') is not null then insert into hub.hire_note (candidate_id, staff_id, text) values (p_id, p_staff, trim(p_note)); end if;$o$,
  $n$  if nullif(trim(p_note), '') is not null then insert into hub.hire_note (candidate_id, staff_id, text) values (p_id, p_staff, trim(p_note)); end if;
  if p_stage is not null and p_stage <> c.stage and p_stage in ('offer', 'declined', 'withdrawn') then
    declare v_role text := coalesce((select h.title from hub.hire_role h where h.id = c.hire_role_id), initcap(c.role));
    begin
      if p_stage = 'offer' then
        perform app._mail_addr(c.email::text, null, 'applicant_offer', 'Good news about your Almash application', 'We would like to offer you the role',
          array['Hi ' || c.name || ', thank you for your time. We would like to offer you the ' || v_role || ' role.', 'We will contact you shortly with the details and the agreement to sign. Reply to this email if you have a question.'],
          null, null, 'hire-stage:' || c.id || ':offer');
      elsif p_stage = 'declined' then
        perform app._mail_addr(c.email::text, null, 'applicant_declined', 'Your Almash application', 'Thank you for applying',
          array['Hi ' || c.name || ', thank you for applying for the ' || v_role || ' role and for your time.', 'We have decided not to move forward with your application this time. We keep your details for future roles that may suit you.'],
          null, null, 'hire-stage:' || c.id || ':declined');
      else
        perform app._mail_addr(c.email::text, null, 'applicant_withdrawn', 'Your Almash application is closed', 'Your application is closed',
          array['Hi ' || c.name || ', as you asked, we have closed your application for the ' || v_role || ' role.', 'You are welcome to apply again whenever a role suits you.'],
          null, null, 'hire-stage:' || c.id || ':withdrawn');
      end if;
    end;
  end if;$n$);

select pg_temp.patch_fn('app.hire_make_staff(uuid, uuid, text)'::regprocedure,
  $o$  return jsonb_build_object('staff_id', v, 'new_account', v_new,$o$,
  $n$  perform app._mail_addr(c.email::text, v, 'staff_hired_welcome', 'Welcome to Almash', 'Welcome to the team',
    array['Hi ' || c.name || ', you are hired as ' || coalesce((select h.title from hub.hire_role h where h.id = c.hire_role_id), initcap(c.role)) || '. Welcome.',
          case when v_new then 'Your Almash account is ready. Sign in, finish your onboarding steps and read the academy lessons for your role.'
               else 'Your existing Almash account now has this role. Sign in to see it.' end],
    'Open Almash', app._hub_url(), 'hire-welcome:' || c.id);
  return jsonb_build_object('staff_id', v, 'new_account', v_new,$n$);

select app._lock_tables();
select app.attach_audit();
select app._grant_server();
