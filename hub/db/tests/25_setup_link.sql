-- 25: the one-time set-password link (migration 0025).
select test.suite('25 setup link');
select test.mk_staff('link_lee');
select test.mk_session(test.id('staff:link_lee')) as sid \gset
select app._setup_link_issue('link_lee@example.test', repeat('a', 64), 'https://hub.example.test/sign-in/set-password?t=x', 24) as issued \gset
select test.eq('issue returns the staff id', :'issued'::uuid, test.id('staff:link_lee'));
select test.eq('an email is queued with the link', (select count(*) from hub.email_outbox where template = 'staff_setup_link' and text like '%set-password?t=x%'), 1::bigint);
select test.throws('an unknown address is refused', $q$select app._setup_link_issue('nobody@example.test', repeat('b', 64), 'https://x.example.test', 24)$q$, 'No live staff');
select test.throws('hours are capped', $q$select app._setup_link_issue('link_lee@example.test', repeat('c', 64), 'https://x.example.test', 100)$q$, '1 to 72');
select test.ok('the web server cannot issue links', not has_function_privilege('hub_app', 'app._setup_link_issue(citext,text,text,int)', 'execute'));
set role hub_app;
select test.ok('a wrong token fails', not app.setup_link_use(repeat('d', 64), 'scrypt$new', 'ip-1'));
select test.ok('the right token sets the password', app.setup_link_use(repeat('a', 64), 'scrypt$new', 'ip-1'));
select test.ok('a used token fails', not app.setup_link_use(repeat('a', 64), 'scrypt$other', 'ip-1'));
reset role;
select test.eq('the password changed', (select password_hash from hub.staff where id = test.id('staff:link_lee')), 'scrypt$new');
select test.ok('open sessions ended', exists (select 1 from hub.session where id = :'sid'::uuid and revoked_at is not null));
select app._setup_link_issue('link_lee@example.test', repeat('e', 64), 'https://x.example.test', 1);
select app._setup_link_issue('link_lee@example.test', repeat('f', 64), 'https://x.example.test', 1);
update hub.staff_setup_link set expires_at = now() - interval '1 minute' where token_hash = repeat('f', 64);
set role hub_app;
select test.ok('a newer link closes the older one', not app.setup_link_use(repeat('e', 64), 'scrypt$z', 'ip-2'));
select test.ok('an expired link fails', not app.setup_link_use(repeat('f', 64), 'scrypt$z', 'ip-2'));
reset role;
