-- 0013: security audit (hub/docs/security/audit-2026-11.md): one email reader, public addresses for bearer cards.
select test.suite('15 security audit');

select test.eq('fullwidth letters read as ASCII', app._email_norm(' ＳＥＣ@Example.test '), 'sec@example.test');
select test.eq('the Kelvin sign reads as k', app._email_norm(E'Kim@example.test'), 'kim@example.test');
select test.eq('a Cyrillic look-alike is refused', app._email_norm(E'аna@example.test'), null);
select test.eq('more than 254 characters is refused', app._email_norm(repeat('a', 250) || '@example.test'), null);

select test.mk_staff('sec_staff');
set role hub_app;
select test.eq('staff sign-in finds the person by a fullwidth address', app.signin_start('ＳＥＣ_STAFF@example.test', 'ip-sec') ->> 'staff_id', test.id('staff:sec_staff')::text);
select test.eq('a Cyrillic look-alike finds nobody', app.signin_start(E'sеc_staff@example.test', 'ip-sec') ->> 'staff_id', null);
reset role;
select test.throws('a look-alike staff address is refused by the table', $$insert into hub.staff (email, name) values (E'аdmin@example.test', 'Look Alike')$$, 'valid email');
insert into hub.staff (email, name, password_hash) values ('ＭＩＸ@Example.test', 'Mix Case', 'scrypt$test');
select test.ok('a staff address is stored plain', exists (select 1 from hub.staff where email::text = 'mix@example.test'));

select test.throws('a bearer card cannot point at an IP address', $$update hub.business_card set summary_url = 'https://10.0.0.5/internal/v1/summary' where slug = (select min(slug) from hub.business_card)$$, 'business_card_public_url');
select test.throws('a bearer card cannot point at a local name', $$update hub.business_card set summary_url = 'https://localhost/summary' where slug = (select min(slug) from hub.business_card)$$, 'business_card_public_url');
select test.throws('a bearer card cannot point at a single-label host', $$update hub.business_card set summary_url = 'https://intranet/summary' where slug = (select min(slug) from hub.business_card)$$, 'business_card_public_url');
