-- kit claim: who may take a business page, and how a wrong claim is undone.
select test.suite('kit claim');
create function pg_temp.refused(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'it worked'; exception when others then return sqlerrm; end $$;
insert into app.biz_claim_terms (version, body) values (1, 'These are the terms of a business page in this test. You say the business is yours.');
insert into app.fx_shop (id, name, slug, place, website, site_ok, published_email, published_url, invite_hash, invite_email, phone) values
  ('00000000-0000-4000-8000-000000470001', 'Pine Rentals', 'pine', 'Barrie', 'https://www.pine-rentals.example.test/', true, 'pine.rentals@gmail.com', 'https://pine-rentals.example.test/contact', null, null, '555 0101'),
  ('00000000-0000-4000-8000-000000470002', 'Lake Boats', 'lake', 'Orillia', 'https://lakeboats.example.test', true, null, null, encode(sha256('oldlake'::bytea), 'hex'), 'info@lakeboats.example.test', null),
  ('00000000-0000-4000-8000-000000470003', 'Chain East', 'chain-east', 'Toronto', 'https://chain.example.test/east', true, null, null, null, null, null),
  ('00000000-0000-4000-8000-000000470004', 'Chain West', 'chain-west', 'Toronto', 'https://chain.example.test/west', true, null, null, null, null, null),
  ('00000000-0000-4000-8000-000000470005', 'Not Read', 'unread', 'Toronto', 'https://unread.example.test', false, 'x@unread.example.test', 'https://unread.example.test', null, null, null),
  ('00000000-0000-4000-8000-000000470008', 'Moved Site', 'moved', 'Toronto', 'https://first.example.test', true, null, null, null, null, null),
  ('00000000-0000-4000-8000-000000470006', 'On A Host', 'hosted', 'Toronto', 'https://onahost.wordpress.com', true, null, null, null, null, null),
  ('00000000-0000-4000-8000-000000470007', 'Gone', 'gone', 'Toronto', 'https://gone.example.test', true, null, null, null, null, null);
update app.fx_shop set gone = true where slug = 'gone';
update app.fx_shop set email_sure = published_email where slug = 'pine';

-- ---------------------------------------------------------------- the rules
create function pg_temp.proof(p_slug text, p_email text) returns text language sql as $$ select app.biz_claim_proof(app.biz_claim_biz(app.biz_claim_id(p_slug)), p_email) $$;
select test.eq('the address on its own website, also at a free mail provider', pg_temp.proof('pine', 'pine.rentals@gmail.com'), 'site_email');
select test.eq('an address at the domain of the website', pg_temp.proof('pine', 'anyone@pine-rentals.example.test'), 'site_domain');
select test.eq('another free mail address, a look-alike, a longer or a shorter name, a part of it: none is a proof',
  (select string_agg(coalesce(pg_temp.proof('pine', e), '-'), '') from unnest(array['pine-rentals@gmail.com', 'info@pine-rental.example.test', 'info@pinerentals.example.test', 'info@pine-rentals.example.test.evil.test', 'info@x.pine-rentals.example.test', 'info@example.test', 'info@evil-pine-rentals.example.test', 'pine.rentals@gmail.com.evil.test']) e), '--------');
select test.eq('a website two shops share proves nothing about one of them', pg_temp.proof('chain-east', 'info@chain.example.test'), null::text);
select test.eq('a website we did not read proves nothing', coalesce(pg_temp.proof('unread', 'x@unread.example.test'), '-') || coalesce(pg_temp.proof('unread', 'y@unread.example.test'), '-'), '--');
select test.eq('the website of the first listing is a proof', pg_temp.proof('moved', 'y@first.example.test'), 'site_domain');
update app.fx_shop set website = 'https://moved.example.test', published_email = 'x@moved.example.test', published_url = 'https://moved.example.test' where slug = 'moved';
select test.eq('another website than that one never is, also when it shows the address itself', coalesce(pg_temp.proof('moved', 'x@moved.example.test'), '-') || coalesce(pg_temp.proof('moved', 'y@moved.example.test'), '-'), '--');
update app.fx_shop set website = 'https://first.example.test' where slug = 'moved';
select test.eq('nor after it changed back', pg_temp.proof('moved', 'y@first.example.test'), null::text);
select test.eq('what counts as another website: another host, another page, one we cannot read, one where there was none', (select string_agg(app.biz_claim_moved(a, b)::text, ' ' order by n) from (values
  (1, 'http://a.test', 'https://www.a.test/'), (2, 'https://a.test/shop/', 'https://a.test/shop'), (3, 'https://a.test/shop', 'https://a.test'), (4, 'a.test', 'https://b.test'), (5, 'https://a.test/~one', 'https://a.test/~two'),
  (6, 'https://a.test', 'https://a.test:x@b.test/'), (7, null, 'https://a.test'), (8, 'https://a.test', null)) v (n, a, b)), 'false false false true true true true true');
select test.eq('a page on a site builder proves nothing about its domain', coalesce(pg_temp.proof('hosted', 'x@wordpress.com'), '-') || coalesce(pg_temp.proof('hosted', 'x@onahost.wordpress.com'), '-'), '--');
select test.eq('an address found on somebody else''s page is not published by the business', (select app.biz_claim_proof(row(gen_random_uuid(), 'A', 'a', 'b', 'https://a.example.test', true, false, true, 'me@evil.test', 'https://evil.test/a', true, 'open')::app.biz_claim_biz, 'me@evil.test')), null::text);
select test.eq('an address that a browser may read in another way has no host at all', (select count(*) from unnest(array['https://pine.test:x@evil.test/', 'https://pine.test@evil.test/', E'https://evil.test\\@pine.test/', E'https://pine.test\\.evil.test', 'https:evil.test', 'https:/evil.test/pine.test', 'https:///evil.test', 'https://pine.test%2eevil.test', 'https://pine.test:', 'https://pine.test:80a',
  E'https://ev\til.test', E'https://evil.test\n', 'https://evil .test', 'https://127.0.0.1', 'https://0x7f.1', 'https://[::1]/', 'https://localhost', 'https://-a.test', 'https://a..test', 'https://b' || chr(252) || 'cher.test', 'ftp://a.test', 'javascript:alert(1)//a.test', '']) u where app.biz_claim_host(u) is not null), 0::bigint);
select test.eq('and plain ones do', (select string_agg(app.biz_claim_host(u), ' ') from unnest(array['https://WWW.Pine-Rentals.test/a@b', 'pine.test', 'http://pine.test:8080?x', 'https://pine.test./#y', ' https://www.pine.test ', 'https://www.ca']) u), 'pine-rentals.test pine.test pine.test pine.test pine.test www.ca');
create function pg_temp.dom(p_site text) returns text language sql as $$ select coalesce(app.biz_claim_proof(row(gen_random_uuid(), 'A', 'a', 'b', p_site, true, false, true, null, null, false, 'open')::app.biz_claim_biz, 'me@' || app.biz_claim_host(p_site)), '-') $$;
select test.eq('a website that is a page on a domain says nothing about the domain', pg_temp.dom('https://campus.example.test/~club') || pg_temp.dom('https://campus.example.test/?shop=1') || pg_temp.dom('https://campus.example.test/'), '--site_domain');
select test.eq('mail and internet providers, hosts, schools and name endings are nobody''s own domain', (select string_agg(h, ' ') from unnest(array['yahoo.co.uk', 'yahoo.fr', 'outlook.fr', 'hotmail.co.uk', 'live.nl', 'gmx.at', 'aol.de', 'orange.fr', 'co.uk', 'com.au', 'qc.ca', 'on.ca', 'gc.ca', 'videotron.ca', 'xplornet.com', 'btinternet.com', 'student.example.edu', 'example.ac.uk', 'shop.square.site', 'sites.google.com', 'pine.pages.dev']) h where not app.biz_claim_shared(h)), null::text);
select test.eq('names that only resemble them are', (select string_agg(h, ' ') from unnest(array['pine.on.ca', 'pine.co.uk', 'yahoorentals.ca', 'livesound.ca', 'outlookcabins.com', 'bell-tents.ca', 'com-rentals.ca', 'edu-rentals.ca', 'aceac.ca']) h where app.biz_claim_shared(h)), null::text);
-- visitors write on websites too, and a website can be one page of somebody else's
create function pg_temp.pub(p_site text, p_email text, p_page text, p_sure boolean) returns text language sql as $$ select coalesce(app.biz_claim_proof(row(gen_random_uuid(), 'A', 'a', 'b', p_site, true, false, false, p_email, p_page, p_sure, 'open')::app.biz_claim_biz, p_email), '-') $$;
select test.eq('a free mail address that a visitor may have written there is no proof', pg_temp.pub('https://pine.example.test', 'evil@gmail.com', 'https://pine.example.test/', false) || pg_temp.pub('https://pine.example.test', 'evil@gmail.com', 'https://pine.example.test/', null), '--');
select test.eq('one the reader is sure of is, and so is one at the website''s own domain, which a visitor cannot have', pg_temp.pub('https://pine.example.test', 'pine@gmail.com', 'https://pine.example.test/contact?a=1', true) || ' ' || pg_temp.pub('https://pine.example.test', 'info@pine.example.test', 'https://pine.example.test/', false), 'site_email site_email');
select test.eq('an address at a mail provider is never at its own domain', pg_temp.pub('https://xplore.ca', 'evil@xplore.ca', 'https://xplore.ca/', false), '-');
select test.eq('for a page on somebody else''s host only that page counts, and what is below it', (select string_agg(pg_temp.pub(s, 'x@gmail.com', u, true), ' ' order by n) from (values
  (1, 'https://portal.example.test/pine', 'https://portal.example.test/pine'), (2, 'https://portal.example.test/pine/', 'https://www.portal.example.test/pine/contact'), (3, 'https://pine.example.test/index.html', 'https://pine.example.test/contact.html'),
  (4, 'https://portal.example.test/pine', 'https://portal.example.test/aaa-evil'), (5, 'https://portal.example.test/pine', 'https://portal.example.test/pine-evil'), (6, 'https://portal.example.test/pine', 'https://portal.example.test/'),
  (7, 'https://portal.example.test/?shop=5', 'https://portal.example.test/?shop=6'), (8, 'https://portal.example.test/?shop=5', 'https://portal.example.test/?shop=5')) v (n, s, u)), 'site_email site_email site_email - - - - site_email');
select test.eq('odd addresses are refused, the rest is lower case', (select string_agg(coalesce(app.biz_claim_mail_ok(e), '-'), ' ') from unnest(array['A@B.CA', 'a@b', 'a@b.ca,c@d.ca', 'a b@c.ca', 'a@b.ca>', 'ä@b.ca', 'a@b..ca', 'a@evil.test@b.ca', E'a@b.ca\nBcc: x@y.ca']) e), 'a@b.ca - - - - - - - -');

-- ---------------------------------------------------------------- the same answer for everything
create function pg_temp.start(p_slug text, p_email text, p_from text default 'f1') returns jsonb language sql as $$ select app.biz_claim_start(jsonb_build_object('slug', p_slug, 'email', p_email, 'name', 'Pat', 'rate_key', p_from)) $$;
create temp table a47 as select pg_temp.start('nothing-here', 'a@example.test') as none, pg_temp.start('gone', 'a@gone.example.test') as gone, pg_temp.start('pine', 'stranger@gmail.com', 'f2') as stranger;
select test.eq('a page that does not exist, one that is off the site and a stranger get the same answer', (select string_agg((select string_agg(k, ',' order by k) from jsonb_object_keys(x) k) || length(x ->> 'key') || coalesce(x ->> 'send', '-'), '|') from (select none x from a47 union all select gone from a47 union all select stranger from a47) y), 'key,send64-|key,send64-|key,send64-');
select test.eq('the stranger gets no link: a person looks', (select status || (select count(*) from app.fx_todo t where t.claim_id = c.id) || (select count(*) from app.biz_claim_link l where l.claim_id = c.id and kind <> 'key') from app.biz_claim c where email = 'stranger@gmail.com'), 'check10');
select test.eq('and the key of the answer opens nothing', app.biz_claim_view((select stranger ->> 'key' from a47)) is null and pg_temp.refused(format('select app.biz_claim_enter(%L)', jsonb_build_object('token', (select stranger ->> 'key' from a47)))) like 'This link has ended%', true);
select test.eq('a document for a claim that does not exist is not taken', app.biz_claim_doc(jsonb_build_object('key', (select none ->> 'key' from a47), 'doc', '{"key": "f"}'::jsonb)) ->> 'ok', 'false');
select test.eq('many tries from one place are stopped', (select pg_temp.refused(format('select count(app.biz_claim_start(jsonb_build_object(''slug'', ''none'', ''email'', ''a@example.test'', ''rate_key'', ''many''))) from generate_series(1, 9)'))), 'That is a lot of tries. Wait an hour, then try again.');
-- anybody who types the address of a claim gets a key for it: a key replaces only the document that came with it
create temp table d47k as select pg_temp.start('pine', 'papers@gmail.com', 'k1') ->> 'key' as owner, pg_temp.start('pine', 'papers@gmail.com', 'k2') ->> 'key' as other;
create function pg_temp.doc(p_key text, p_file text) returns jsonb language sql as $$ select app.biz_claim_doc(jsonb_build_object('key', p_key, 'doc', jsonb_build_object('key', p_file, 'type', 'image/png', 'bytes', 5))) $$;
create function pg_temp.docs() returns text language sql as $$ select string_agg(app.biz_claim_doc_of((d ->> 'id')::uuid) ->> 'key', ' ' order by app.biz_claim_doc_of((d ->> 'id')::uuid) ->> 'key') from jsonb_array_elements(app.biz_claim_list(200)) l, jsonb_array_elements(l -> 'docs') d where l ->> 'email' = 'papers@gmail.com' $$;
select test.eq('the document of the owner', pg_temp.doc((select owner from d47k), 'a1'), '{"ok": true, "drop": null}'::jsonb);
select test.eq('another person with the same address does not remove it', (pg_temp.doc((select other from d47k), 'b1') ->> 'drop') is null and pg_temp.docs() = 'a1 b1', true);
select test.eq('the same key replaces its own, and the server deletes that file', (pg_temp.doc((select owner from d47k), 'a2') ->> 'drop') || ' ' || pg_temp.docs(), 'a1 a2 b1');
select test.ok('the To do tells staff that there is more than one', (select t.body from app.fx_todo t join app.biz_claim c on c.id = t.claim_id where c.email = 'papers@gmail.com') like '%There are 2 now%');
insert into app.biz_claim_file (claim_id, key_hash, file) select c.id, 'h' || n, jsonb_build_object('key', 'n' || n) from app.biz_claim c, generate_series(1, 8) n where c.email = 'papers@gmail.com';
create temp table d47n as select pg_temp.start('pine', 'papers@gmail.com', 'k3') ->> 'key' as k;
select test.eq('ten are enough: one more is not taken and drives none out', (pg_temp.doc((select k from d47n), 'c1'))::text || array_length(string_to_array(pg_temp.docs(), ' '), 1), '{"ok": false, "full": true}10');
select test.eq('while the owner can still send a better one', pg_temp.doc((select owner from d47k), 'a3') ->> 'drop', 'a2');
select app.biz_claim_do(jsonb_build_object('id', (select id from app.biz_claim where email = 'papers@gmail.com'), 'do', 'refuse', 'note', 'not theirs'), null);
update app.biz_claim set updated_at = now() - interval '31 days', ended_at = now() - interval '31 days' where email = 'papers@gmail.com';
create temp table d47d as select jsonb_array_length(app.biz_claim_due(now()) -> 'docs') as n;
select test.eq('30 days after the answer all of them are deleted', (select n from d47d)::text || (select count(*) from app.biz_claim_file f join app.biz_claim c on c.id = f.claim_id where c.email = 'papers@gmail.com'), '100');
update app.rate_limit_hits set hits = 0;
-- one address hears from us a few times a day at most, whoever asks
select count(pg_temp.start('lake', 'crew@lakeboats.example.test', 'g' || n)) from generate_series(1, 7) n;
select test.eq('an inbox cannot be filled by others', (select count(*) from app.biz_claim_link l join app.biz_claim c on c.id = l.claim_id where c.email = 'crew@lakeboats.example.test' and l.kind = 'proof'), 4::bigint);

-- ---------------------------------------------------------------- the link, once
create temp table l47 as select pg_temp.start('pine', 'Pine.Rentals@gmail.com', 'f3') #>> '{send,token}' as t;
select test.eq('only the hash is kept', (select count(*) from app.biz_claim_link where token_hash = (select t from l47)) || '|' || (select count(*) from app.biz_claim_link where token_hash = app.biz_claim_hash((select t from l47))), '0|1');
select test.eq('opening it changes nothing', app.biz_claim_view((select t from l47)) ->> 'state', 'open');
select test.eq('and shows no address and no request', (select string_agg(k, ',' order by k) from jsonb_object_keys(app.biz_claim_view((select t from l47))) k) || ' ' || (app.biz_claim_view((select t from l47)) ->> 'mail'), 'business,mail,place,slug,started,state p***@gmail.com');
create temp table e47 as select app.biz_claim_enter(jsonb_build_object('token', (select t from l47))) ->> 'session' as s;
select test.eq('used once', pg_temp.refused(format('select app.biz_claim_enter(%L)', jsonb_build_object('token', (select t from l47)))), 'This link has ended or was already used. Ask for a new one.');
select test.eq('a guessed link', pg_temp.refused($q$select app.biz_claim_enter('{"token": "00000000000000000000000000000000"}')$q$), 'This link has ended or was already used. Ask for a new one.');
select test.eq('its page can send a new one, to the same address only', (app.biz_claim_view((select t from l47)) ->> 'state') || (app.biz_claim_again(jsonb_build_object('token', (select t from l47), 'email', 'evil@evil.test', 'rate_key', 'f3')) #>> '{send,email}'), 'againpine.rentals@gmail.com');
select test.eq('an expired link does not open', pg_temp.refused(format('select app.biz_claim_enter(%L)', jsonb_build_object('token', app.biz_claim_link_new((select id from app.biz_claim where email = 'pine.rentals@gmail.com'), 'resume', '-1 minute')))), 'This link has ended or was already used. Ask for a new one.');

-- ---------------------------------------------------------------- the steps
select test.eq('they start with what we know', (select (s ->> 'step') || (s #>> '{details,business}') || (s #>> '{details,phone}') || (s ->> 'email') from app.biz_claim_steps((select s from e47)) s), 'detailsPine Rentals555 0101pine.rentals@gmail.com');
select test.eq('a stranger''s session shows nothing', app.biz_claim_steps('nope'), null::jsonb);
create function pg_temp.save(p jsonb) returns jsonb language sql as $$ select app.biz_claim_save(p || jsonb_build_object('session', (select s from e47))) $$;
select test.eq('the terms cannot be signed first', pg_temp.refused($q$select pg_temp.save('{"step": "terms", "agree": true, "signed": "Pat Pine"}')$q$), 'Confirm your details first.');
select pg_temp.save('{"step": "details", "name": "Pat Pine", "business": "Pine Rentals Ltd", "phone": "555 0101 22", "about": "Skis", "email": "evil@evil.test"}');
select test.eq('another address in the form changes nothing', (select email from app.biz_claim where status = 'proven'), 'pine.rentals@gmail.com');
select test.eq('left and back: the next step waits, the details are kept', (select (s ->> 'step') || (s #>> '{details,business}') from app.biz_claim_steps((select s from e47)) s), 'passwordPine Rentals Ltd');
select test.eq('no password yet: no signature', pg_temp.refused($q$select pg_temp.save('{"step": "terms", "agree": true, "signed": "Pat Pine"}')$q$), 'Choose a password first.');
select pg_temp.save(jsonb_build_object('step', 'password', 'password_hash', repeat('h', 60)));
create function pg_temp.sign(p_more jsonb) returns jsonb language sql as $$ select pg_temp.save(jsonb_build_object('step', 'terms', 'agree', true, 'signed', 'Pat Pine', 'sha256', (select sha256 from app.biz_claim_terms where version = 1)) || p_more) $$;
select test.eq('unticked, unsigned, or another text than the one shown', pg_temp.refused($q$select pg_temp.sign('{"agree": false}')$q$) || pg_temp.refused($q$select pg_temp.sign('{"signed": " "}')$q$) || pg_temp.refused($q$select pg_temp.sign('{"sha256": "x"}')$q$),
  'Tick the box to agree to the terms.Type your full name to sign.The terms have changed. Read them again, then sign.');
select test.eq('nothing is theirs before the last step', (select owner_id from app.fx_shop where slug = 'pine'), null::uuid);

-- ---------------------------------------------------------------- two people at once
create temp table t47 as select pg_temp.start('pine', 'boss@pine-rentals.example.test', 'f4') #>> '{send,token}' as t;
select test.eq('the second person is told, and does not get in', (select (r ->> 'ok') || (r ->> 'taken') || coalesce(r ->> 'session', '-') from app.biz_claim_enter(jsonb_build_object('token', (select t from t47))) r), 'falsetrue-');
select test.eq('a person of our team finds out who runs it', (select title from app.fx_todo t join app.biz_claim c on c.id = t.claim_id where c.email like 'boss@%'), 'Two people claim Pine Rentals');
select test.ok('and the database itself allows one owner', pg_temp.refused($q$update app.biz_claim set status = 'proven', proven_at = now() where email like 'boss@%'$q$) like '%biz_claim_one%');
create temp table d47 as select pg_temp.sign('{}') as r;
select test.eq('signed: the account is theirs', (select (r ->> 'done') || (r ->> 'email') from d47) || (select (s.owner_id = a.id)::text || s.name from app.fx_shop s join app.fx_account a on a.email = 'pine.rentals@gmail.com' where s.slug = 'pine'), 'truepine.rentals@gmail.comtruePine Rentals Ltd');
select test.eq('what was signed is on record, the password is not', (select terms_version || terms_name || coalesce(password_hash, '-') || coalesce(session_hash, '-') from app.biz_claim where status = 'done'), '1Pat Pine--');
select test.eq('the other claims end, with their To dos', (select count(*) from app.biz_claim where business_id = '00000000-0000-4000-8000-000000470001' and status in ('sent', 'check', 'proven')) || '|' || (select count(*) from app.fx_todo t join app.biz_claim c on c.id = t.claim_id where c.business_id = '00000000-0000-4000-8000-000000470001'), '0|0');
select test.eq('a page with an owner answers like any other, and sends nothing', (select coalesce(r ->> 'send', '-') || length(r ->> 'key') from pg_temp.start('pine', 'boss@pine-rentals.example.test', 'f5') r), '-64');
select test.ok('the closed steps stay closed', pg_temp.refused($q$select pg_temp.sign('{}')$q$) like 'These steps are closed%');

-- ---------------------------------------------------------------- an invitation, and the word to the published address
update app.fx_shop set published_email = 'info@lakeboats.example.test', published_url = 'https://lakeboats.example.test/' where slug = 'lake';
truncate e47; insert into e47 select app.biz_claim_enter('{"token": "oldlake"}') ->> 'session';
select test.eq('an invitation of the brand opens the steps, once', (select via || proof || status from app.biz_claim where email = 'info@lakeboats.example.test') || (app.biz_claim_view('oldlake') ->> 'state') || left(pg_temp.refused($q$select app.biz_claim_enter('{"token": "oldlake"}')$q$), 19), 'inviteinviteprovenagainThis link has ended');
select app.biz_claim_close('00000000-0000-4000-8000-000000470002', 'test');
select test.eq('removed: the steps are closed at once', app.biz_claim_steps((select s from e47)), null::jsonb);
truncate e47;
insert into app.fx_quiet values ('nobody@example.test');
update app.rate_limit_hits set hits = 0;
insert into e47 select app.biz_claim_enter(jsonb_build_object('token', pg_temp.start('lake', 'crew@lakeboats.example.test', 'f6') #>> '{send,token}')) ->> 'session';
select pg_temp.save('{"step": "details", "name": "Kim Lake", "business": "Lake Boats"}'); select pg_temp.save(jsonb_build_object('step', 'password', 'password_hash', repeat('h', 60)));
select test.eq('the address on the website hears who took the page', (select (r #>> '{tell,email}') || ' ' || (r #>> '{tell,by}') from pg_temp.sign('{}') r), 'info@lakeboats.example.test c***@lakeboats.example.test');

-- ---------------------------------------------------------------- undo
select id as wrong from app.biz_claim where status = 'done' and email = 'crew@lakeboats.example.test' \gset
select test.eq('undo needs a reason', pg_temp.refused(format('select app.biz_claim_do(%L, null)', jsonb_build_object('id', :'wrong', 'do', 'undo'))), 'Write why this claim was wrong.');
select app.biz_claim_do(jsonb_build_object('id', :'wrong', 'do', 'undo', 'note', 'The owner called: not a member of the crew.'), null);
select test.eq('undone: the page is free, as it was', (select coalesce(owner_id::text, '-') || name || coalesce(about, '-') from app.fx_shop where slug = 'lake') || (select status || details::text from app.biz_claim where id = :'wrong'), '-Lake Boats-undone{}');
select test.eq('and the same address does not get back in by itself', pg_temp.start('lake', 'crew@lakeboats.example.test', 'f7') ->> 'send', null::text);
select test.eq('nor another one at the same domain, nor the one on the website: a person looks', coalesce(pg_temp.start('lake', 'second@lakeboats.example.test', 'f7') ->> 'send', '-') || coalesce(pg_temp.start('lake', 'info@lakeboats.example.test', 'f7') ->> 'send', '-'), '--');
select test.eq('both wait', (select string_agg(status, ' ') from app.biz_claim where email in ('second@lakeboats.example.test', 'info@lakeboats.example.test') and status <> 'ended'), 'check check');
select test.ok('the To do says why', (select t.body from app.fx_todo t join app.biz_claim c on c.id = t.claim_id where c.email = 'second@lakeboats.example.test') like '%An earlier claim of this page was undone.%');
update app.fx_shop set invite_hash = encode(sha256('newlake'::bytea), 'hex') where slug = 'lake';
select test.eq('and an invitation does not go around it', app.biz_claim_enter('{"token": "newlake"}') - 'business', '{"ok": false, "check": true}'::jsonb);
update app.biz_claim set updated_at = now() - interval '2 years', ended_at = now() - interval '2 years' where id = :'wrong';
select test.eq('also years later', pg_temp.start('lake', 'third@lakeboats.example.test', 'f7') ->> 'send', null::text);
select test.eq('a person who checked it lets the owner in', app.biz_claim_enter(jsonb_build_object('token', app.biz_claim_do(jsonb_build_object('id', (select id from app.biz_claim where email = 'second@lakeboats.example.test'), 'do', 'call', 'note', 'Kim answered at the registry number'), null) #>> '{send,token}')) ->> 'ok', 'true');
select app.biz_claim_close('00000000-0000-4000-8000-000000470002', 'test');

-- ---------------------------------------------------------------- a proof has to hold when the link is opened
update app.rate_limit_hits set hits = 0;
insert into app.fx_shop (id, name, slug, place, website) values ('00000000-0000-4000-8000-000000470012', 'Turned', 'turned', 'Barrie', 'https://turned.example.test'), ('00000000-0000-4000-8000-000000470013', 'Said No', 'said-no', 'Barrie', 'https://saidno.example.test');
create temp table c47 as select pg_temp.start('turned', 'a@turned.example.test', 'h1') #>> '{send,token}' as t;
update app.fx_shop set website = 'https://turned-evil.example.test' where slug = 'turned';
select test.eq('the website changed after the link went out: a person looks', app.biz_claim_enter(jsonb_build_object('token', (select t from c47))) - 'business', '{"ok": false, "check": true}'::jsonb);
select test.eq('with a To do', (select status || (select count(*) from app.fx_todo t where t.claim_id = c.id) from app.biz_claim c where email = 'a@turned.example.test'), 'check1');
select test.ok('and is told not to trust the number on that website', (select t.body from app.fx_todo t join app.biz_claim c on c.id = t.claim_id where c.email = 'a@turned.example.test') like '%Do not use the phone number on that website%');

-- a no from the team is not asked again with a proof in hand
create temp table r47 as select pg_temp.start('said-no', 'one@saidno.example.test', 'h2') #>> '{send,token}' as one, pg_temp.start('said-no', 'two@saidno.example.test', 'h2') #>> '{send,token}' as two;
select app.biz_claim_do(jsonb_build_object('id', (select id from app.biz_claim where email = 'one@saidno.example.test'), 'do', 'refuse', 'note', 'Let go last week'), null);
select test.eq('refused: the same address gets nothing, though it is at the domain of the website', coalesce(pg_temp.start('said-no', 'one@saidno.example.test', 'h3') ->> 'send', '-') || (select count(*) from app.biz_claim where email = 'one@saidno.example.test'), '-1');
select test.eq('another address there waits for a person, also with a link in hand', coalesce(pg_temp.start('said-no', 'three@saidno.example.test', 'h3') ->> 'send', '-') || (app.biz_claim_enter(jsonb_build_object('token', (select two from r47))) ->> 'check'), '-true');
update app.biz_claim set ended_at = now() - interval '31 days', updated_at = now() - interval '31 days' where email = 'one@saidno.example.test';
update app.rate_limit_hits set hits = 0;
select test.ok('after a month it may be asked again', pg_temp.start('said-no', 'one@saidno.example.test', 'h4') #>> '{send,token}' is not null);
select app.biz_claim_enter(jsonb_build_object('token', pg_temp.start('said-no', 'one@saidno.example.test', 'h4') #>> '{send,token}'));
select app.biz_claim_do(jsonb_build_object('id', (select id from app.biz_claim where email = 'one@saidno.example.test' and status = 'proven'), 'do', 'end', 'note', 'Not the owner'), null);
select test.eq('ended by the team on the steps: the next try waits for a person', pg_temp.start('said-no', 'one@saidno.example.test', 'h5') ->> 'send', null::text);
select test.eq('it is on their list', (select count(*) from app.biz_claim where email = 'one@saidno.example.test' and status = 'check'), 1::bigint);

-- ---------------------------------------------------------------- staff
select id as asked from app.biz_claim where email = 'stranger@gmail.com' \gset
insert into app.biz_claim (id, business_id, email, via, status) values ('00000000-0000-4000-8000-000000470099', '00000000-0000-4000-8000-000000470003', 'east@example.test', 'page', 'check');
select test.eq('a check without a note, or of a document that is not there, is no check', pg_temp.refused($q$select app.biz_claim_do('{"id": "00000000-0000-4000-8000-000000470099", "do": "call"}', null)$q$) || pg_temp.refused($q$select app.biz_claim_do('{"id": "00000000-0000-4000-8000-000000470099", "do": "document", "note": "seen it"}', null)$q$),
  'Write what you checked, for example who answered at which number.There is no document on this claim.');
create temp table s47 as select app.biz_claim_do('{"id": "00000000-0000-4000-8000-000000470099", "do": "call", "note": "Lee answered at the number on the site"}', '00000000-0000-4000-8000-000000460001') as r;
select test.eq('nobody who only typed a name in the form is greeted by it, before that inbox wrote it itself', (select count(*) from (select (select r from s47) #> '{send}' x union all select pg_temp.start('slow-x', 'a@example.test') -> 'send') y where x ->> 'name' is not null), 0::bigint);
select test.eq('checked by phone: the link goes to the address of the claim, and says who checked', (select r #>> '{send,email}' from s47) || (select proof || (proof_by is not null)::text from app.biz_claim where id = '00000000-0000-4000-8000-000000470099'), 'east@example.testcalltrue');
select test.eq('and that link works', app.biz_claim_enter(jsonb_build_object('token', (select r #>> '{send,token}' from s47))) ->> 'ok', 'true');
select app.biz_claim_do('{"id": "00000000-0000-4000-8000-000000470099", "do": "refuse", "note": "Not theirs"}', null);
select test.eq('refused: closed for a month', pg_temp.start('chain-east', 'east@example.test', 'f8') ->> 'send' is null and (select count(*) from app.biz_claim where email = 'east@example.test') = 1, true);

-- ---------------------------------------------------------------- reminders: day 2, 5 and 10
insert into app.fx_shop (id, name, slug, place, website) values ('00000000-0000-4000-8000-000000470010', 'Slow Co', 'slow', 'Sudbury', 'https://slow.example.test'), ('00000000-0000-4000-8000-000000470011', 'Slow Two', 'slow-two', 'Sudbury', 'https://slowtwo.example.test');
insert into app.biz_claim (business_id, email, via, status, proof, remind_from, last_mail_at, proven_at) values ('00000000-0000-4000-8000-000000470010', 'me@slow.example.test', 'page', 'proven', 'site_domain', '2026-03-02 15:00Z', '2026-03-02 15:00Z', '2026-03-02 15:00Z'), ('00000000-0000-4000-8000-000000470011', 'me@slow.example.test', 'page', 'proven', 'call', '2026-03-02 15:00Z', '2026-03-02 15:00Z', '2026-03-02 15:00Z');
update app.biz_claim set status = 'ended' where email <> 'me@slow.example.test' and status in ('sent', 'check', 'proven');
create function pg_temp.due(p text) returns integer language sql as $$ select jsonb_array_length(app.biz_claim_due(p::timestamptz) -> 'mails') $$;
select test.eq('not before day 2, not at night', pg_temp.due('2026-03-03 16:00Z') || '|' || pg_temp.due('2026-03-05 04:00Z'), '0|0');
select test.eq('day 2: one email a day for one address, though it has two claims', pg_temp.due('2026-03-04 16:00Z') || '|' || pg_temp.due('2026-03-04 17:00Z') || '|' || pg_temp.due('2026-03-05 17:00Z'), '1|0|1');
select test.eq('day 5, then day 10', pg_temp.due('2026-03-07 17:00Z') || '|' || pg_temp.due('2026-03-08 17:30Z') || '|' || pg_temp.due('2026-03-09 17:40Z') || '|' || pg_temp.due('2026-03-12 17:00Z') || '|' || pg_temp.due('2026-03-13 18:00Z'), '1|1|0|1|1');
select test.eq('three in all for each', (select string_agg(reminders::text, ',') from app.biz_claim where email = 'me@slow.example.test'), '3,3');
select pg_temp.due('2026-03-15 17:00Z');
select test.eq('then a person', (select count(*) from app.fx_todo where title like 'Help finish a claim: Slow%'), 2::bigint);
select pg_temp.due('2026-04-02 17:00Z');
select test.eq('after 30 days the page is free again, and the To do closes', (select string_agg(distinct status || why, ',') from app.biz_claim where email = 'me@slow.example.test') || (select count(*) from app.fx_todo where title like 'Help finish a claim: Slow%'), 'endednot finished0');
insert into app.biz_claim (business_id, email, via, status, proof, remind_from, last_mail_at) values ('00000000-0000-4000-8000-000000470011', 'typed@example.test', 'page', 'sent', 'call', '2026-03-02 15:00Z', '2026-03-02 15:00Z');
create temp table o47 as select sum(pg_temp.due(d)) as n from unnest(array['2026-03-04 17:00Z', '2026-03-05 17:00Z', '2026-03-07 17:30Z', '2026-03-12 17:00Z', '2026-03-20 17:00Z']) d;
select test.eq('a link nobody opened: that one email in all, however long it waits, and a To do for a person',
  (select n from o47) || '|' || (select reminders || status from app.biz_claim where email = 'typed@example.test') || '|' || (select count(*) from app.fx_todo where title like 'Help finish a claim: Slow Two%'), '0|0sent|1');
delete from app.biz_claim where email = 'typed@example.test'; delete from app.fx_todo where title like 'Help finish a claim: Slow Two%';
insert into app.biz_claim (business_id, email, via, status, proof, remind_from, proven_at) values ('00000000-0000-4000-8000-000000470010', 'nobody@example.test', 'page', 'proven', 'call', '2026-03-02 15:00Z', '2026-03-02 15:00Z');
select test.eq('who unsubscribed gets none', pg_temp.due('2026-03-04 17:00Z'), 0);
update app.biz_claim set email = 'some@example.test' where email = 'nobody@example.test'; update app.fx_shop set gone = true where slug = 'slow';
create temp table g47 as select pg_temp.due('2026-03-04 17:00Z') as n;
select test.eq('a removed page gets none, and its claim ends', (select n from g47) || (select status from app.biz_claim where email = 'some@example.test'), '0ended');
update app.rate_limit_hits set hits = 0;
create temp table n47 as select pg_temp.start('slow-two', 'info@slowtwo.example.test', 'f9') #>> '{send,token}' as t;
select app.biz_claim_stop((select t from n47));
select test.eq('"I did not ask for this" ends it, and the link with it', (select status || why from app.biz_claim where email = 'info@slowtwo.example.test') || pg_temp.refused(format('select app.biz_claim_enter(%L)', jsonb_build_object('token', (select t from n47)))), 'endednot askedThis link has ended or was already used. Ask for a new one.');
select test.eq('and nobody can start it again there for a week', pg_temp.start('slow-two', 'info@slowtwo.example.test', 'f10') ->> 'send', null::text);

-- ---------------------------------------------------------------- a person deletes the account
update app.rate_limit_hits set hits = 0;
insert into app.fx_shop (id, name, slug, place, website) values ('00000000-0000-4000-8000-000000470014', 'Leaver', 'leaver', 'Barrie', 'https://leaver.example.test');
truncate e47; insert into e47 select app.biz_claim_enter(jsonb_build_object('token', pg_temp.start('leaver', 'me@leaver.example.test', 'j1') #>> '{send,token}')) ->> 'session';
select pg_temp.save('{"step": "details", "name": "Lee Leaver", "business": "Not The Name", "about": "x"}'); select pg_temp.save(jsonb_build_object('step', 'password', 'password_hash', repeat('h', 60))); select pg_temp.sign('{"signed": "Lee Leaver"}');
select id as left_id, account_id as left_acc from app.biz_claim where email = 'me@leaver.example.test' and status = 'done' \gset
select app.biz_claim_forget(:'left_acc', 'Me@leaver.example.test');
select test.eq('what a claim keeps about the person goes; the signature stays as a fact', (select email || (name is null and terms_name is null and details = '{}' and terms_at is not null)::text from app.biz_claim where id = :'left_id'), 'deleted' || '@deleted.invalid' || 'true');
select test.eq('the page is free, as it was before the claim', (select coalesce(owner_id::text, '-') || name || coalesce(about, '-') from app.fx_shop where slug = 'leaver') || (select status || (before ->> 'name') from app.biz_claim where id = :'left_id'), '-Leaver-endedLeaver');
select test.ok('until somebody says it was wrong the page is claimed as any other', pg_temp.start('leaver', 'new@leaver.example.test', 'j2') #>> '{send,token}' is not null);
select test.eq('deleting the account does not defeat the undo', (app.biz_claim_do(jsonb_build_object('id', :'left_id', 'do', 'undo', 'note', 'The owner phoned us'), null) -> 'cleaned')::text, '{"pages": 0, "wrong": true}');
select test.eq('it is on record', (select status from app.biz_claim where id = :'left_id'), 'undone');
select test.eq('and the next claims go to a person', pg_temp.start('leaver', 'new2@leaver.example.test', 'j3') ->> 'send', null::text);
select test.throws('undone once is enough', format('select app.biz_claim_do(%L, null)', jsonb_build_object('id', :'left_id', 'do', 'undo', 'note', 'again again')));

select test.eq('no browser role reaches any of it', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) r where n.nspname = 'app' and p.proname like 'biz\_claim%' and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
