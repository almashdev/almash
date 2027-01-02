-- 0066 (REQ-161): nobody reads a customer's sign-in or signing code in the hub.
-- A business texts "Your sign-in code is NNNNNN" through the shared line. The hub kept those words in hub.comms_text_out and, when the
-- phone provider reported the text, in hub.comms_event: the pop-up, the thread, the inbox list, the staff agents and the business's own
-- call and text history all read them, so a staff member could ask for a code for a customer's number and sign in as that customer.
--   1. app._code_hidden: a code text keeps its words and its digits read 000000, so it is still known as a code text (as CarmaCars 8051).
--      The words are those of noReplyNeeded (kit comms/messages.ts); hub/src/lib/phone/code-words.test.ts fails when the two differ.
--   2. A trigger on both tables puts that text in, on every way a row is written, now and later. The text that goes to the phone never
--      comes from these rows: the route sends the words it was asked to send, also when it is tried again.
--   3. app.missed_call_done was the one function that sent the stored words: it sends its own words now.
--   4. An emailed code leaves the outbox as soon as it was sent or refused (before: within a minute, 0037).
--   5. The rows already kept.
-- docs/changes/hub-0066.md. Tests: hub/db/tests/51_codes_hidden.sql, hub/src/lib/phone/code-words.test.ts.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------------------------------------ 1. the rule
-- Not a sign-in code: the code of a door or a booking, a discount, a postal code. Those words are set aside first, so a text with only
-- such a code stays as it is. The signing words are only here: noReplyNeeded also decides that nobody answers a text, and a customer
-- who writes "my signing code 1234 fails" must be answered.
create function app._code_hidden(p text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when p ~ '[0-9]{4}|[0-9]{3}[ -][0-9]{3}' and (
      t.w ~* '\y(verification code|security code|one[ -]time (pass)?code|otp|passcode|log ?in code|sign[ -]in code|is your( [a-z]+){0,3} code|your( [a-z]+){0,3} code is|do not share)\y'
      or length(t.w) <= 100 and (
        t.w ~* '^(your |the )?(verification |login |security |one[ -]time )?code:?\s*[0-9]{4,8}[.!]?$'
        or t.w ~* '^[0-9]{4,8} is your( [a-z]+){0,3} code\y'
        or t.w ~* '^use [0-9]{4,8} to (log|sign)[ -]?in\y')
      or t.w ~* '\y(signing code|sign(ing)?[ -]?in code|log[ -]in code|code to (sign|log)|code for (signing|logging)|(use|enter|type) (the |this |your )?(code )?[0-9]{3}[ -]?[0-9]{1,5} to (sign|log))\y'
      or t.w ~* '\yyour( [a-z]+){0,3} code: ?[0-9]{3}[ -]?[0-9]{1,5}(?![0-9])')
    -- six noughts for four digits can pass the 1600 characters that a row holds
    then left(regexp_replace(p, '(?<![0-9])([0-9]{4,8}|[0-9]{3}[ -][0-9]{3})(?![0-9])', '000000', 'g'), 1600) else p end
  from (select regexp_replace(btrim(p), '\y(door|access|entry|gate|lock ?box|building|garage|wi-?fi|booking|reservation|order|tracking|promo|discount|coupon|gift|prize|referral|postal|zip|area) codes?\y', '(other)', 'gi') as w) t;
$$;

-- ------------------------------------------------------------------------------------------------ 2. every row, every writer
create function app._code_hide_row() returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  new.body := app._code_hidden(new.body);
  return new;
end $$;
create trigger code_hidden before insert or update of body on hub.comms_text_out for each row when (new.body is not null) execute function app._code_hide_row();
create trigger code_hidden before insert or update of body on hub.comms_event for each row when (new.body is not null) execute function app._code_hide_row();
revoke all on function app._code_hidden(text), app._code_hide_row() from public;

-- ------------------------------------------------------------------------------------------------ 3. what is sent
select pg_temp.patch_fn('app.missed_call_done(jsonb)'::regprocedure, $o$'to', t.e164, 'body', o.body)$o$, $n$'to', t.e164, 'body', v_body)$n$);

-- ------------------------------------------------------------------------------------------------ 4. the emailed code
select pg_temp.patch_fn('app.outbox_result(uuid,jsonb)'::regprocedure, $o$  end case;
$o$, $n$  end case;
  update hub.email_outbox set subject = 'Your Almash sign-in code', html = '', text = '' where id = p_id and category = 'customer' and status <> 'queued';
$n$);

-- ------------------------------------------------------------------------------------------------ 5. what is already kept
update hub.comms_text_out set body = app._code_hidden(body) where body is distinct from app._code_hidden(body);
update hub.comms_event set body = app._code_hidden(body) where body is distinct from app._code_hidden(body);
update hub.email_outbox set subject = 'Your Almash sign-in code', html = '', text = '' where category = 'customer' and status <> 'queued' and html <> '';
