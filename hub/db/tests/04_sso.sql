-- 04: SSO (6.5): access per membership, one-time 60-second codes bound to one business, the claims, the 5-minute check,
-- and revocation. The signature itself is tested in src/lib/sso/*.test.ts.
select test.suite('04 sso');

select test.mk_business('zilla');
select test.mk_business('cleano');
select test.mk_business('ajaro', 'paused');
select test.mk_staff('two_biz_tim');
select test.mk_staff('owner_omar', true);
select test.grant(test.id('staff:two_biz_tim'), 'zilla', 'finance');
select test.grant(test.id('staff:two_biz_tim'), 'cleano', 'support');

create temp table s (k text primary key, sid uuid);
insert into s values ('tim', test.mk_session(test.id('staff:two_biz_tim'))), ('tim_aal1', test.mk_session(test.id('staff:two_biz_tim'), 'aal1')),
                     ('omar', test.mk_session(test.id('staff:owner_omar')));
grant select on s to hub_app;
create function pg_temp.h(t text) returns text language sql as $$ select encode(digest(t, 'sha256'), 'hex') $$;

set role hub_app;
select test.eq('a member gets a code and the registered redirect',
  app.sso_authorize((select sid from s where k = 'tim'), 'zilla', 'nonce-0123456789abcdef', pg_temp.h('code-1')) ->> 'redirect', 'https://zilla.example.test/staff/sso/callback');
select test.eq('the second business works with the same session (one sign-in)',
  app.sso_authorize((select sid from s where k = 'tim'), 'cleano', 'nonce-0123456789abcdef', pg_temp.h('code-2')) ->> 'ok', 'true');
select test.eq('a third business answers no_access with its name',
  app.sso_authorize((select sid from s where k = 'tim'), 'ajaro', 'nonce-0123456789abcdef', pg_temp.h('code-3')) ->> 'error', 'no_access');
select test.eq('an aal1 session must finish the second factor first',
  app.sso_authorize((select sid from s where k = 'tim_aal1'), 'zilla', 'nonce-0123456789abcdef', pg_temp.h('code-4')) ->> 'error', 'sign_in');
select test.eq('the owner gets the admin role of a business without a membership',
  app.sso_authorize((select sid from s where k = 'omar'), 'cleano', 'nonce-0123456789abcdef', pg_temp.h('code-5')) ->> 'ok', 'true');
select test.eq('a paused business refuses even the owner',
  app.sso_authorize((select sid from s where k = 'omar'), 'ajaro', 'nonce-0123456789abcdef', pg_temp.h('code-6')) ->> 'error', 'no_access');

-- exchange
select test.eq('a code is refused by another business', app.sso_exchange('cleano', pg_temp.h('code-1')) ->> 'error', 'invalid_code');
select test.eq('the code is spent by that wrong try (single use)', app.sso_exchange('zilla', pg_temp.h('code-1')) ->> 'error', 'invalid_code');
select test.eq('the claims carry role, functions, aal2, mv and the nonce',
  (select c ->> 'aud' || '/' || (c ->> 'role') || '/' || (c ->> 'aal') || '/' || (c ->> 'mv') || '/' || (c ->> 'nonce') || '/' || (c ->> 'owner')
     from (select app.sso_exchange('cleano', pg_temp.h('code-2')) -> 'claims' as c) x),
  'cleano/support/aal2/1/nonce-0123456789abcdef/false');
select test.eq('a used code cannot be exchanged again', app.sso_exchange('cleano', pg_temp.h('code-2')) ->> 'error', 'invalid_code');
select test.eq('the owner''s claims name the admin role and owner true',
  (select (c ->> 'role') || '/' || (c ->> 'owner') from (select app.sso_exchange('cleano', pg_temp.h('code-5')) -> 'claims' as c) x), 'admin/true');
reset role;
select app.sso_authorize((select sid from s where k = 'tim'), 'zilla', 'nonce-0123456789abcdef', pg_temp.h('code-7'));
update hub.sso_code set expires_at = now() - interval '1 second' where code_hash = pg_temp.h('code-7');
select test.eq('an expired code is refused', app.sso_exchange('zilla', pg_temp.h('code-7')) ->> 'error', 'invalid_code');
select test.ok('a code lives 60 seconds', (select bool_and(expires_at - now() between interval '-1 hour' and interval '61 seconds') from hub.sso_code));
select test.ok('sso_issue is audited with the role', exists (select 1 from hub.audit_log where action = 'sso_issue' and business = 'cleano' and detail ->> 'role' = 'support'));
select test.ok('a refusal is audited', exists (select 1 from hub.audit_log where action = 'sso_denied' and business = 'ajaro'));

-- the 5-minute check
select test.eq('check: active with role and mv', (select (c ->> 'active') || '/' || (c ->> 'role') || '/' || (c ->> 'mv') from (select app.sso_check((select sid from s where k = 'tim'), 'zilla') c) x), 'true/finance/1');
select app.membership_grant(test.id('staff:owner_omar'), test.id('staff:two_biz_tim'), 'zilla', 'admin');
select test.eq('a role change raises mv and the check returns the new role',
  (select (c ->> 'role') || '/' || (c ->> 'mv') from (select app.sso_check((select sid from s where k = 'tim'), 'zilla') c) x), 'admin/2');
select test.eq('the grant payload is what /staff/sync receives',
  (select (p ->> 'role') || '/' || (p ->> 'mv') || '/' || (p ->> 'status') from (select app.membership_grant(test.id('staff:owner_omar'), test.id('staff:two_biz_tim'), 'zilla', 'finance', array['refunds']) p) x),
  'finance/3/active');
select test.throws('a function the role does not offer is refused',
  format('select app.membership_grant(%L, %L, ''cleano'', ''support'', array[''refunds''])', test.id('staff:owner_omar'), test.id('staff:two_biz_tim')), 'function is not one');
select app.membership_end(test.id('staff:owner_omar'), test.id('staff:two_biz_tim'), 'cleano');
select test.eq('an ended membership makes the check inactive', app.sso_check((select sid from s where k = 'tim'), 'cleano') ->> 'active', 'false');
select test.eq('the other business stays active', app.sso_check((select sid from s where k = 'tim'), 'zilla') ->> 'active', 'true');

do $$
declare r jsonb;
begin
  r := app.staff_set_status(test.id('staff:owner_omar'), test.id('staff:two_biz_tim'), 'suspended');
  perform test.eq('suspension: the check answers inactive at once', app.sso_check((select sid from s where k = 'tim'), 'zilla') ->> 'active', 'false');
  perform test.eq('suspension: the push payload names both businesses with status ended',
    (select string_agg((x ->> 'business') || ':' || (x ->> 'status'), ',' order by x ->> 'business') from jsonb_array_elements(r) x), 'cleano:ended,zilla:ended');
  perform app.staff_set_status(test.id('staff:owner_omar'), test.id('staff:two_biz_tim'), 'active');
end $$;

-- sign-out at the hub lists the businesses to push the revoke to
do $$
declare v_sid uuid := test.mk_session(test.id('staff:two_biz_tim'));
begin
  perform test.eq('sign-out lists the businesses with a membership', app.signout(v_sid) -> 'businesses', '["zilla"]'::jsonb);
  perform test.eq('and the session is gone', app.sso_check(v_sid, 'zilla') ->> 'active', 'false');
end $$;

-- rate limit: 30 authorizations a minute per session
do $$
declare v_sid uuid := test.mk_session(test.id('staff:owner_omar')); r jsonb;
begin
  for i in 1..30 loop r := app.sso_authorize(v_sid, 'zilla', 'nonce-0123456789abcdef', pg_temp.h('rl-' || i)); end loop;
  perform test.eq('the 30th authorization in a minute passes', r ->> 'ok', 'true');
  perform test.eq('the 31st is refused', app.sso_authorize(v_sid, 'zilla', 'nonce-0123456789abcdef', pg_temp.h('rl-31')) ->> 'error', 'rate_limited');
end $$;

-- the actor claims for page reads and actions
select test.eq('actor claims name the role for that business',
  (select (c ->> 'role') || '/' || (c ->> 'aud') from (select app.actor_claims((select sid from s where k = 'omar'), 'zilla') c) x), 'admin/zilla');

-- signing keys: the key set and the signing key
select app.signing_key_add('hub-old', '{"kty":"OKP","crv":"Ed25519","x":"AAAA"}', '\x01');
update hub.signing_key set created_at = now() - interval '30 days' where kid = 'hub-old';
select app.signing_key_add('hub-new', '{"kty":"OKP","crv":"Ed25519","x":"BBBB"}', '\x02');
select test.eq('a new key is published but does not sign for its first 24 hours', app.signing_key_current() ->> 'kid', 'hub-old');
select test.eq('both keys are in the published set', (select string_agg(k ->> 'kid', ',' order by k ->> 'kid') from jsonb_array_elements(app.jwks() -> 'keys') k), 'hub-new,hub-old');
update hub.signing_key set created_at = now() - interval '25 hours' where kid = 'hub-new';
select test.eq('after 24 hours the new key signs', app.signing_key_current() ->> 'kid', 'hub-new');
select test.eq('the rotation status names the key the new one replaced', app.signing_key_status() -> 'replaced', '["hub-old"]'::jsonb);
select app.signing_key_retire('hub-old');
select test.eq('a retired key stays published for 24 hours', jsonb_array_length(app.jwks() -> 'keys'), 2);
update hub.signing_key set retired_at = now() - interval '25 hours' where kid = 'hub-old';
select test.eq('then it leaves the set', (select string_agg(k ->> 'kid', ',') from jsonb_array_elements(app.jwks() -> 'keys') k), 'hub-new');
select test.throws('a private part can never be stored in the public key', 'insert into hub.signing_key (kid, public_jwk, private_enc) values (''bad'', ''{"kty":"OKP","crv":"Ed25519","x":"A","d":"B"}'', ''\x00'')', 'check constraint');
