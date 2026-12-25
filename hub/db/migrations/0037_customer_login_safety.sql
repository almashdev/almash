-- 0037: the customer login, made ready to be switched on (REQ-114). Codes have 8 digits, many wrong codes in an hour tell the
-- owner, and a code is removed from the outbox once it was sent or can no longer be.
-- docs/changes/hub-0037.md. Test: hub/db/tests/33_customer_login.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 6 digits stay valid for the image that ran before this one
select pg_temp.patch_fn('app.customer_code_request(text,text,text,text,text)'::regprocedure, $o$if p_code !~ '^[0-9]{6}$' then raise exception 'A code has 6 digits.'$o$, $n$if p_code !~ '^[0-9]{6}([0-9]{2})?$' then raise exception 'A code has 8 digits.'$n$);

-- Codes run out after 5 wrong tries, so many wrong ones in an hour is somebody trying many addresses.
-- One alert a day, so a new day's attempt shows as new to somebody who has seen the last one.
select pg_temp.patch_fn('app.customer_code_use(text,text,text,text,text)'::regprocedure,
$o$    update hub.customer_code set attempts = attempts + 1 where browser_hash = p_browser_hash;$o$,
$n$    update hub.customer_code set attempts = attempts + 1 where browser_hash = p_browser_hash;
    if not app.rate_check('customer-wrong-all', coalesce((app._customer_cfg() ->> 'wrong_per_hour')::int, 60), interval '1 hour') then
      insert into hub.alert (business, ext_id, severity, title, detail, url, raised_at)
      select b.slug, 'hub:customer-wrong-codes:' || to_char(now(), 'YYYY-MM-DD'), 'urgent', 'Many wrong customer sign-in codes in one hour',
             'Somebody may be guessing codes. Each code still ends after 5 wrong tries. The customer login can be switched off under Businesses.', '/businesses', now()
        from hub.business b order by (b.slug = 'almash') desc, b.sort, b.slug limit 1
      on conflict (business, ext_id) do update set cleared_at = null, raised_at = now();
    end if;$n$);

-- The minute tick and every new code come through here, so a code is gone from the table within a minute of its use.
select pg_temp.patch_fn('app.customer_mail_take(uuid)'::regprocedure, $o$  with due as ($o$,
$n$  update hub.email_outbox set subject = 'Your Almash sign-in code', html = '', text = '' where category = 'customer' and status <> 'queued' and html <> '';
  with due as ($n$);
