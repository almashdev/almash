-- 0013 security audit (November 2026, hub/docs/security/audit-2026-11.md): one email reader for staff sign-in and
-- applications (checklist 20), and a bearer card's address must be a public https name, never a bare IP or a local name.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- NFKC (fullwidth letters, the Kelvin sign), trimmed, lower case, printable ASCII only, 254 characters at most; else null.
create function app._email_norm(p text) returns text language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare v text;
begin
  if p is null then return null; end if;
  v := lower(btrim(normalize(p, NFKC)));
  if v = '' or length(v) > 254 or v !~ '^[\x21-\x7e]+$' or v !~ '^[^@]+@[^@]+\.[^@]{2,}$' then return null; end if;
  return v;
end $$;
create function app._email_guard() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
declare v text;
begin
  if new.email is null then return new; end if;
  v := app._email_norm(new.email::text);
  if v is null then raise exception 'Enter a valid email address.' using errcode = '22023'; end if;
  new.email := v;
  return new;
end $$;
create trigger email_guard before insert or update of email on hub.staff for each row execute function app._email_guard();
create trigger email_guard before insert or update of email on hub.hire_candidate for each row execute function app._email_guard();

select pg_temp.patch_fn('app.signin_start(citext, text)'::regprocedure,
  $o$where email = p_email;$o$, $o$where email = app._email_norm(p_email::text)::citext;$o$);
select pg_temp.patch_fn('app.careers_apply(text, jsonb)'::regprocedure,
  $o$v_email citext := lower(trim(p ->> 'email'));$o$, $o$v_email citext := app._email_norm(p ->> 'email');$o$);

-- the hub sends a brand's read-only key to this address: a public name only (no IP literal, no single-label host)
alter table hub.business_card add constraint business_card_public_url check (summary_url is null or (
  summary_url !~ '^https://([0-9.]+|localhost)(:[0-9]+)?/' and summary_url ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]+)?/'));

select app._lock_tables();
select app._grant_server();
