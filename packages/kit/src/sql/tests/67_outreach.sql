-- outreach.sql.tmpl: letters to the press and to businesses (REQ-161)
select test.suite('kit outreach');
select test.mk_staff('o_admin', 'admin'), test.mk_staff('o_sales', 'sales'), test.mk_staff('o_agent', 'admin'), test.mk_staff('o_sagent', 'sales');
insert into app.agent_role (role, label, brief, staff_id, enabled) values ('growth', 'Growth', repeat('Find who to write to. ', 4), test.id('staff:o_agent'), true), ('sales', 'Sales', repeat('Answer the people who ask. ', 4), test.id('staff:o_sagent'), true)
  on conflict (role) do update set staff_id = excluded.staff_id;
create function test.o_words(p_story boolean) returns text language sql as $$ select E'{{hello}}\n\n{{opening}}\n\nWe are {{brand}}. We lend tents to 3 towns.' || case when p_story then E'\n\n{{article}}' else '' end || E'\n\n{{site}}/about\n\n{{brand}}' $$;
create function test.o_kind(p_kind text, p_role text, p_story boolean default false, p_more text default '', p_facts jsonb default '[{"say": "We lend tents to 3 towns", "page": "/about"}]') returns void language sql as $$
  insert into app.outreach_kind (kind, label, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts)
  values (p_kind, initcap(p_kind), p_role, p_story, 'Anybody who fits this test of the letters', array['We are writing because {{organization}} lends things.'], 'Answer from our public pages only.', 'Tents for {{organization}}',
    test.o_words(p_story) || p_more, 'We wrote to {{organization}} last week about tents. {{brand}}', p_facts) $$;

-- the words
select test.throws('a figure without its page is refused', $$select test.o_kind('press', 'growth', false, ' We have 900 tents.')$$, '%figure 900 has no fact%');
select test.throws('a fact that is not in the letter is refused', $$select test.o_kind('press', 'growth', false, '', '[{"say": "We lend tents to 3 towns", "page": "/about"}, {"say": "We deliver by boat", "page": "/about"}]')$$, '%not in the letter%');
select test.throws('a letter without any fact is refused', $$select test.o_kind('press', 'growth', false, '', '[]')$$, '%facts:%');
select test.throws('the word for costing nothing is refused', $$select test.o_kind('press', 'growth', false, ' Joining is free.')$$, '%at no charge%');
select test.throws('a long dash is refused', format($$select test.o_kind('press', 'growth', false, %L)$$, ' Tents ' || chr(8212) || ' good ones.'), '%long dash%');
select test.throws('a placeholder nobody fills is refused', $$select test.o_kind('press', 'growth', false, ' {{price}}')$$, '%placeholder%');
select test.o_kind('press', 'growth', true), test.o_kind('partner', 'sales'), test.o_kind('shop', 'sales');
insert into app.outreach_story (slug, title, pitch, article, sources, good_until) values ('tents', 'How to dry a tent after the rain', 'It explains three steps for a dry tent.', repeat('Dry the tent before you pack it. ', 8), '{https://facts.test/tents}', '2031-12-31');
select test.eq('all kinds and stories arrive off', (select count(*) filter (where enabled) from app.outreach_kind) + (select count(*) filter (where is_active) from app.outreach_story), 0::bigint);
select test.throws('a kind is never on unread, not even by a direct change', $$update app.outreach_kind set enabled = true where kind = 'press'$$, '%outreach_kind_seen%');

-- who we are and who switches
create function test.o_set(p jsonb, p_by text default 'o_admin') returns jsonb language sql as $$ select app.outreach_settings_save(test.id('staff:' || p_by), p) $$;
create function test.o_read(p_kind text) returns jsonb language sql as $$ select test.o_set(jsonb_build_object('kind', p_kind, 'seen', app._outreach_words(k))) from app.outreach_kind k where k.kind = p_kind $$;
select test.throws('without our mailing address the sample cannot be approved', $$select test.o_read('press')$$, '%mailing address%');
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "site": "https://tents.test", "address": "1 Sample Street, Toronto, ON M5V 0A1", "email": "none", "phone": "12"}'::jsonb $$;
select test.throws('nor without an email address or a phone number', $$select test.o_read('press')$$, '%email address or phone number%');
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "address": "1 Sample Street, Toronto, ON M5V 0A1", "email": "hello@tents.test"}'::jsonb $$;
select test.throws('nor without our website', $$select test.o_read('press')$$, '%website%');
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "legal_name": "Sample Tents Inc.", "site": "https://tents.test", "address": "1 Sample Street, Toronto, ON M5V 0A1", "email": "hello@tents.test", "phone": "+1 416 555 0100"}'::jsonb $$;
select test.throws('unread: it cannot be switched on', $$select test.o_set('{"kind": "press", "enabled": true}')$$, '%Read the sample%');
select test.throws('other words than those on the screen are not approved', $$select test.o_set('{"kind": "press", "seen": "old"}')$$, '%words changed%');
select test.throws('staff who are no Admin change nothing', $$select test.o_set('{"kind": "press", "enabled": true}', 'o_sales')$$, '%Admin does this%');
select test.throws('an agent cannot approve or switch, though its account is an Admin''s', $$select test.o_set('{"kind": "press", "enabled": true}', 'o_agent')$$, '%Admin does this%');
select test.throws('an agent does not read the page with the addresses', $$select app.outreach_read(test.id('staff:o_agent'))$$, '%Admin only%');
select test.o_read('press');
select test.throws('a letter that carries a story needs one that is on', $$select test.o_set('{"kind": "press", "enabled": true}')$$, '%Switch on a story%');
select test.o_set('{"story": "tents", "is_active": true}');
select test.ok('the sample shows both letters, filled, with our address, before anybody is on the list', (select s ->> 'letter' ~ 'Sample Business lends things' and s ->> 'letter' ~ 'facts.test/tents' and s ->> 'follow_up' ~ 'Following up' and s::text !~ '\{\{' and s #>> '{footer,address}' ~ 'Sample Street' from app.outreach_sample('press') s));

-- who may be written to
create function test.o_add(p_kind text, p_org text, p_mail text, p_page text, p_more jsonb default '{}', p_by text default 'o_agent') returns uuid language sql as $$
  select (app.outreach_save(test.id('staff:' || p_by), jsonb_build_object('kind', p_kind, 'organization', p_org, 'email', p_mail, 'page_url', p_page, 'story', 'tents', 'opening', '1', 'country', 'CA') || p_more) ->> 'id')::uuid $$;
create function test.o_seen(p_id uuid, p jsonb default '{}') returns text language sql as $$ select app.outreach_checked(jsonb_build_object('id', p_id, 'read', true, 'shown', true, 'named', true) || p) $$;
create function test.o_state(p_org text) returns text language sql as $$ select status || coalesce('|' || reason, '') from app.outreach_contact where organization = p_org $$;
select test.throws('until the site says whom it knows, nobody may be written to', $$select test.o_add('press', 'Alpha News', 'news@alphanews.test', 'https://alphanews.test/contact')$$, '%has not said yet%');
create table test.o_known (why text, name text, email text, site text);
create table test.o_else (email text);
grant usage on schema test to kit_owner; grant select on test.o_known, test.o_else to kit_owner;
create or replace function app._outreach_people() returns table (why text, name text, email text, site text) language sql stable as $$ select why, name, email, site from test.o_known $$;
create or replace function app._outreach_elsewhere(p_email text, p_domain text) returns text language sql stable as $$ select 'We invited them last week' from test.o_else where email = p_email or app.outreach_mail_domain(email) = p_domain limit 1 $$;
insert into test.o_known values ('Already a lead', 'Kim', 'boss@knownlead.test', null), ('Already a partner', 'Known Partner Ltd.', null, null), ('Already a supplier', null, 'us@gmail.com', 'www.knownsupplier.test/shop');
insert into test.o_else values ('hello@invited.test');
select test.throws('a directory page is refused', $$select test.o_add('press', 'A Paper', 'news@apaper.test', 'https://www.yelp.ca/biz/a-paper')$$, '%directory%');
select test.throws('the first line is one of ours, never words of the agent or of a page that steers it', $$select test.o_add('press', 'A Paper', 'news@apaper.test', 'https://apaper.test/contact', '{"opening": "Somebody cheats its customers."}')$$, '%number of one of the openings%');
select test.throws('a jobs mailbox is refused', $$select test.o_add('press', 'A Paper', 'careers@apaper.test', 'https://apaper.test/contact')$$, '%something else%');
select test.throws('a machine''s mailbox is refused', $$select test.o_add('press', 'A Paper', 'no-reply@apaper.test', 'https://apaper.test/contact')$$, '%machine%');
select test.throws('our own company is refused', $$select test.o_add('press', 'A Paper', 'news@tents.test', 'https://tents.test/contact')$$, '%Our own company%');
select test.throws('a government address is refused', $$select test.o_add('press', 'City Office', 'news@city.gc.ca', 'https://city.gc.ca/contact')$$, '%government%');
select test.throws('a country whose rules are not built in is refused', $$select test.o_add('press', 'A Paper', 'news@apaper.test', 'https://apaper.test', '{"country": "FR"}')$$, '%CA or US%');
select test.throws('and so is its own ending on the address', $$select test.o_add('press', 'A Paper', 'news@apaper.fr', 'https://apaper.fr')$$, '%Outside Canada%');
select test.throws('somebody we know is refused by the domain of the page too, when it shows another address', $$select test.o_add('shop', 'Some Tents', 'sometents@gmail.com', 'https://www.knownlead.test/contact')$$, '%Already a lead%');
select test.throws('and by name', $$select test.o_add('shop', 'The Known Partner Inc.', 'info@otherdomain.test', 'https://otherdomain.test')$$, '%Already a partner%');
select test.throws('and by their website, when all we have else is a gmail address', $$select test.o_add('shop', 'Supplies And More', 'hi@knownsupplier.test', 'https://knownsupplier.test/contact')$$, '%Already a supplier%');
select test.throws('one that got another letter of ours is refused', $$select test.o_add('shop', 'Invited', 'owner@invited.test', 'https://invited.test')$$, '%invited them last week%');
select app.email_suppress('news@stopped.test', 'unsubscribe');
select test.throws('an address on the stop list is refused', $$select test.o_add('press', 'Stopped', 'news@stopped.test', 'https://stopped.test')$$, '%stop list%');
insert into app.inbound_mail (message_id, from_address, to_address, subject, received_at, status) values ('o-wrote', 'joe@wrotetous.test', 'hi@tents.test', 'Hello', now(), 'waiting');
select test.throws('a colleague of somebody who wrote to us is refused', $$select test.o_add('shop', 'Wrote To Us', 'info@wrotetous.test', 'https://wrotetous.test')$$, '%already write to us%');
select test.throws('staff are refused', format($$select test.o_add('press', 'A Paper', %L, 'https://apaper.test/contact')$$, (select email from app.staff where id = test.id('staff:o_sales'))), '%Our own staff%');
select test.eq('insurers and brokers are refused from the start, by name and by website', (select string_agg(coalesce(app.outreach_block('info@' || h, 'https://' || h, n), 'may'), '|') from (values ('Maple Brokers', 'maple.test'), ('Maple', 'mapleinsurance.test'), ('Maple Claims Adjusters', 'mapleclaims.test'), ('Maple Tents', 'mapletents.test')) v(n, h)),
  'This business does not write to companies of that kind|This business does not write to companies of that kind|This business does not write to companies of that kind|may');
select test.throws('a name in other letters than ours is refused', $$select test.o_add('shop', 'Acme ' || chr(1073) || chr(1077), 'info@acme.test', 'https://acme.test')$$, '%plain signs only%');
select test.throws('the Sales agent takes answers, it adds nobody', $$select test.o_add('shop', 'Acme', 'info@acme.test', 'https://acme.test', '{}', 'o_sagent')$$, '%Growth agent%');
select test.throws('staff add nobody', $$select test.o_add('shop', 'Acme', 'info@acme.test', 'https://acme.test', '{}', 'o_sales')$$, '%Growth agent%');

-- the page check
select test.o_add('press', 'Alpha News', 'news@alphanews.test', 'https://alphanews.test/contact') as alpha \gset
select test.throws('a second address at the same business is refused', $$select test.o_add('press', 'Alpha', 'editor@alphanews.test', 'https://alphanews.test/team')$$, '%already on the list%');
select test.eq('switched off: no page is read, nothing is wanted, Growth has no work', format('%s|%s|%s', app.outreach_checks_due(), (select coalesce(sum(app.outreach_wanted(kind)), 0) from app.outreach_kind), (select count(*) from app.outreach_work('growth', '2031-07-08 15:00+00'))), '[]|0|0');
select test.o_add('press', 'Beta News', 'news@betanews.test', 'https://betanews.test') as beta \gset
select test.o_add('press', 'Gamma News', 'news@gammanews.test', 'https://gammanews.test') as gamma \gset
select test.o_add('press', 'Delta News', 'news@deltanews.test', 'https://deltanews.test') as delta \gset
select test.o_add('press', 'Epsilon News', 'news@epsilonnews.test', 'https://epsilonnews.test') as eps \gset
select test.eq('only a page that shows the address, names the business and has no note against it makes it ready',
  test.o_seen(:'alpha') || ',' || test.o_seen(:'beta', '{"shown": false}') || ',' || test.o_seen(:'gamma', '{"named": false}') || ',' || test.o_seen(:'delta', '{"refuses": "No solicitation"}') || ',' || test.o_seen(:'eps'), 'ready,held,held,held,ready');
select test.eq('a directory''s page for one shop, with the shop''s name and gmail address, is not the shop''s website; its own site is, and a name the page does not show is dropped',
  test.o_seen(test.o_add('shop', 'Smith Tents', 'smithtents@gmail.com', 'https://sampledirectory.test/biz/smith-tents')) || '|' || test.o_state('Smith Tents') || '|' ||
  test.o_seen(test.o_add('shop', 'The Jones Tents Ltd.', 'jonestents@gmail.com', 'https://www.jones-tents.test/contact', '{"person": "Sam Jones"}'), '{"person": false}') || '|' || coalesce((select person from app.outreach_contact where organization = 'The Jones Tents Ltd.'), 'no name'),
  'held|held|The page is not this business''s own website|ready|no name');
select test.eq('a directory that shows its own address is not the shop either', test.o_seen(test.o_add('shop', 'Joes Print Shop', 'info@torontoshopfinder.test', 'https://torontoshopfinder.test/shops/joes-print-shop')), 'held');
select test.eq('a page that moved to another site is not theirs', test.o_seen(test.o_add('shop', 'Moved Away', 'info@movedaway.test', 'https://movedaway.test'), '{"url": "https://www.facebook.com/movedaway"}') || '|' || test.o_state('Moved Away'), 'held|held|The page is a directory or a social page');
select test.eq('a site whose address carries the name is its own: shortened, accented, hyphened; a town or a trade alone is not, nor a short word inside another one',
  (select string_agg(app.outreach_own_site(n, h, s)::text, ',' order by i) from (values (1, 'Jones Print Shop', 'jonesprintshop.ca', true), (2, 'Café Déjà Vue', 'www.cafe-deja-vue.ca', true), (3, 'Toronto Star', 'thestar.com', false),
    (4, 'The Toronto Print Shop Ltd.', 'torontoprintshop.ca', true), (5, 'Markham Cleaning Centre', 'markhambusiness.ca', false), (6, 'Jones Print Shop', 'jonesdirectory.ca', true),
    (7, 'Ace Tents', 'marketplacelist.ca', false), (8, 'Ace Tents', 'acerentals.ca', false), (9, 'The Ace Tents', 'theace.ca', false), (10, '3M', '3m.com', false), (11, 'Sunny Maple Tents', 'mymaplestore.ca', false)) v(i, n, h, s)), 'true,true,true,true,false,false,false,true,true,true,true');
update app.outreach_contact set status = 'closed' where kind = 'shop';
update app.outreach_contact set proof_at = '2031-07-07 16:00+00', created_at = '2031-07-07 16:00+00' where status = 'ready';
update app.outreach_contact set created_at = '2031-07-07 16:01+00' where id = :'eps';

-- sending. Tue Jul 8 2031, 11:00 in Toronto
create function test.o_draw(r jsonb, l jsonb) returns jsonb language sql as $$
  select jsonb_build_object('id', l ->> 'id', 'unsubscribe_url', 'https://tents.test/u?a=1&t=' || (l ->> 'id'),
      'html', '<p>' || concat_ws('. ', l ->> 'notice', l ->> 'reason') || '</p>Tent &amp; Co<br>1 Sample Street, Toronto, ON M5V 0A1<br>' || (r #>> '{brand,site}') || '<br>' || (r #>> '{brand,reach}') || '<a href="https://tents.test/u?a=1&amp;t=' || (l ->> 'id') || '">Unsubscribe</a>',
      'text', (l ->> 'body') || E'\n' || concat_ws('. ', l ->> 'notice', l ->> 'reason') || E'\nTent & Co\n1 Sample Street,\nToronto, ON M5V 0A1\n' || (r #>> '{brand,site}') || E'\n' || (r #>> '{brand,reach}') || E'\nhttps://tents.test/u?a=1&t=' || (l ->> 'id')) $$;
create function test.o_go(p_at timestamptz) returns integer language plpgsql as $$
declare r jsonb := app.outreach_run(p_at); l jsonb; n integer := 0;
begin
  for l in select * from jsonb_array_elements(r -> 'letters') loop
    if app.outreach_queue(test.o_draw(r, l)) then n := n + 1; end if;
  end loop;
  return n;
end $$;
create function test.o_sent(p_at timestamptz) returns integer language sql as $$ with s as (update app.notification_outbox set status = 'sent', sent_at = p_at, message_id = 'provider-' || id where template = 'outreach_letter' and status = 'queued' returning 1) select count(*)::integer from s $$;
-- the sender as it works: it has read what is queued, and asks for each one
create function test.o_send(p_at timestamptz) returns text language plpgsql as $$
declare x record; v text := '';
begin
  for x in select id from app.notification_outbox where template = 'outreach_letter' and status = 'queued' order by to_address loop v := v || case when app.outreach_claim(x.id::text, p_at) then 'y' else 'n' end; end loop;
  return v;
end $$;
create function test.o_box() returns text language sql as $$ select count(*) filter (where status = 'queued') || '/' || count(*) filter (where status = 'sent') from app.notification_outbox where template = 'outreach_letter' $$;
select test.eq('switched off: nothing is made', test.o_go('2031-07-08 15:00+00'), 0);
select test.o_set('{"kind": "press", "enabled": true, "daily_max": 1}');
update app.outreach_kind set enabled_at = '2031-07-08 14:00+00' where kind = 'press';
select test.eq('not on a Sunday, not before ten, not on a holiday', test.o_go('2031-07-06 15:00+00') + test.o_go('2031-07-08 12:00+00') + test.o_go('2031-07-01 15:00+00'), 0);
select test.eq('working days leave out the holidays of Canada and the United States', (select string_agg(app._outreach_day(d)::text, ',' order by o) from unnest('{2031-07-08,2031-07-04,2031-09-01,2031-10-13,2031-11-27,2031-12-26,2031-05-19,2031-05-26,2031-04-11,2031-02-17,2031-03-17}'::date[]) with ordinality x(d, o)), 'true,false,false,false,false,false,false,false,false,false,true');
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "site": "https://tents.test", "address": null}'::jsonb $$;
select test.eq('without our mailing address nothing is sent, though the kind is on', test.o_go('2031-07-08 15:00+00'), 0);
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "legal_name": "Sample Tents Inc.", "site": "https://tents.test", "address": "1 Sample Street, Toronto, ON M5V 0A1", "email": "hello@tents.test", "phone": "+1 416 555 0100"}'::jsonb $$;
select app.outreach_run('2031-07-08 15:00+00') as made \gset
select (:'made'::jsonb #>> '{letters,0,id}') as letter \gset
select test.throws('a letter without its unsubscribe link does not enter the outbox', format($$select app.outreach_queue(jsonb_build_object('id', %L, 'html', 'x', 'text', 'x'))$$, :'letter'), '%unsubscribe link%');
select test.throws('a letter that does not show our mailing address does not enter the outbox', format($$select app.outreach_queue(jsonb_build_object('id', %L, 'html', 'Tent &amp; Co', 'text', 'Tent & Co', 'unsubscribe_url', 'https://tents.test/u'))$$, :'letter'), '%does not show 1 Sample Street%');
create function test.o_lacks(p_what text) returns jsonb language sql as $$ select d || jsonb_build_object('text', replace(d ->> 'text', p_what, 'x')) from app.outreach_message m, lateral (select test.o_draw(jsonb_build_object('brand', jsonb_build_object('site', 'https://tents.test', 'reach', 'hello@tents.test, +1 416 555 0100')), jsonb_build_object('id', m.id, 'body', 'b', 'reason', 'Alpha News shows this address on its website'))) x(d) where m.state = 'made' $$;
select test.throws('nor one without our website', $$select app.outreach_queue(test.o_lacks(E'\nhttps://tents.test\n'))$$, '%does not show https://tents.test%');
select test.throws('nor one without our email address and phone number', $$select app.outreach_queue(test.o_lacks('hello@tents.test'))$$, '%does not show hello@tents.test, +1 416 555 0100%');
select test.eq('a letter that was not handed over is given again, not written twice, and then it is the day''s only one', test.o_go('2031-07-08 15:01+00') || '|' || test.o_go('2031-07-08 15:05+00') || '|' || test.o_box(), '1|0|1/0');
select test.eq('it is marketing, with its unsubscribe link', (select string_agg(format('%s|%s|%s', to_address, category, unsubscribe_url is not null), ';') from app.notification_outbox where template = 'outreach_letter'), 'news@alphanews.test|marketing|t');
select test.ok('the letter holds the line, the article with its source, and no open placeholder', (select body ~ 'because Alpha News lends things' and body ~ 'facts\.test/tents' and body !~ '\{\{' and subject = 'Tents for Alpha News' from app.outreach_message));
select test.o_sent('2031-07-08 15:10+00');
select test.eq('the day''s number is used up', test.o_go('2031-07-08 15:20+00'), 0);
select test.eq('the next day the next one', test.o_go('2031-07-09 15:00+00'), 1);
select test.o_sent('2031-07-09 15:10+00');
select test.eq('no follow-up before a week', test.o_go('2031-07-14 15:00+00'), 0);
-- Epsilon answers before its follow-up
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-eps0', 'sales@epsilonnews.test', 'hi@tents.test', 'A tent for the weekend', 'Do you have one?', now(), 'waiting');
select test.eq('another person at the company who writes about something else is no answer to the letter', test.o_state('Epsilon News') || '|' || (app.outreach_answer('sales@epsilonnews.test', 'A tent for the weekend') is null), 'sent|true');
delete from app.inbound_mail where message_id = 'o-eps0';
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-eps1', 'news@epsilonnews.test', 'hi@tents.test', 'Automatic reply: away', 'I am away. Do not email me until Monday.', now(), 'system');
select test.eq('an out of office answer is no answer', test.o_state('Epsilon News'), 'sent');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-eps', 'writer@epsilonnews.test', 'hi@tents.test', 'RE: Tents for Epsilon News', E'Thank you, can we print it?\n\n________________________________\nFrom: Tent\nSent: Tuesday\nUnsubscribe at any time', now(), 'waiting');
select test.eq('an answer of a colleague counts, and the unsubscribe line of our own letter below it does not', test.o_state('Epsilon News') || '|' || coalesce(app._outreach_stopped('news@epsilonnews.test'), 'may'), 'replied|may');
select test.eq('the engine learns whose it is, what we wrote and that an answer goes out', (select format('%s|%s|%s|%s', a ->> 'role', a ->> 'organization', a #>> '{wrote,subject}', a ->> 'answer') from app.outreach_answer('writer@epsilonnews.test', 'another subject') a), 'growth|Epsilon News|Tents for Epsilon News|true');
select test.o_go('2031-07-15 15:20+00'), test.o_sent('2031-07-15 15:30+00'), test.o_go('2031-07-16 15:20+00'), test.o_go('2031-07-28 15:20+00');
select test.eq('one follow-up to the one who did not answer, then nothing more', (select string_agg(c.organization || m.step, ',' order by m.created_at) from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id), 'Alpha News1,Epsilon News1,Alpha News2');
select test.eq('Growth is asked for more, one wait a day, and other roles are not', (select string_agg(ref, ',') from app.outreach_work('growth', '2031-07-28 15:40+00')) || '|' || (select count(*) from app.outreach_work('sales', '2031-07-28 15:40+00')) || (select count(*) from app.outreach_work('growth', '2031-07-27 15:40+00')), 'outreach:2031-07-28|00');
select test.ok('the agent''s view holds no addresses and no letters', (select t ? 'contacts' and t::text !~ '@' and not t::text ~ 'lend tents' from app.outreach_tool(test.id('staff:o_agent')) t));
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-alpha', 'news@alphanews.test', 'hi@tents.test', 'Re: Following up', 'Please remove us from your list.', now(), 'waiting');
select test.eq('asked to stop: on the stop list, closed, and no answer goes out', test.o_state('Alpha News') || '|' || app._outreach_stopped('news@alphanews.test') || '|' || (app.outreach_answer('news@alphanews.test', 'x') ->> 'answer'), 'declined|Asked us to stop, or said no|unsubscribe|false');

-- a complaint stops the kind, and what waits is taken back
select test.o_seen(test.o_add('press', x || ' News', 'news@' || lower(x) || 'news.test', 'https://' || lower(x) || 'news.test')) from unnest(array['Zeta', 'Eta']) x;
update app.outreach_contact set proof_at = '2031-07-29 16:00+00' where status = 'ready';
update app.outreach_kind set daily_max = 5 where kind = 'press';
select test.o_go('2031-07-30 14:30+00');
select test.o_set('{"kind": "press", "enabled": false}');
select test.eq('switched off: the waiting letter is taken back and its business can be written to later', test.o_box() || '|' || (select count(*) from app.outreach_contact where status = 'ready' and kind = 'press'), '0/3|2');
select test.o_set('{"kind": "press", "enabled": true}');
update app.outreach_kind set enabled_at = '2031-07-08 14:00+00' where kind = 'press';
update app.outreach_message set pulled_at = '2031-07-30 14:31+00' where state = 'pulled';
select test.eq('switched on again: it goes', test.o_go('2031-07-30 17:00+00') || '|' || test.o_box(), '1|1/3');
-- the sender already had one that we took back
update app.notification_outbox set status = 'sent', sent_at = '2031-07-30 17:01+00' where template = 'outreach_letter' and status = 'queued';
select m.id as late, m.contact_id as latec from app.outreach_message m where m.state = 'queued' \gset
update app.outreach_contact set status = 'closed' where kind = 'press' and status = 'ready';
update app.outreach_message set state = 'pulled', pulled_at = '2031-07-30 17:01+00' where id = :'late';
update app.outreach_contact set status = 'ready' where id = :'latec';
select test.o_go('2031-07-30 19:30+00') as again \gset
select test.eq('a letter taken back too late counts as sent: nobody gets it twice', :'again' || '|' || (select m.state || '|' || c.status from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where m.id = :'late'), '0|sent|sent');
select test.o_seen(test.o_add('press', x || ' News', 'news@' || lower(x) || 'news.test', 'https://' || lower(x) || 'news.test')) from unnest(array['Theta', 'Iota']) x;
update app.outreach_contact set proof_at = '2031-07-30 16:00+00' where status = 'ready';
select test.o_go('2031-07-31 14:30+00');
insert into app.email_suppression (address, reason) values ('news@epsilonnews.test', 'complaint');
select test.o_go('2031-07-31 15:20+00');
select test.eq('one complaint: the kind is off, nothing waits, its businesses can be written to later and an Admin is told once',
  (select format('%s|%s|%s|%s', k.enabled, test.o_box(), (select count(*) from app.outreach_contact where status = 'ready' and kind = 'press'), (select count(*) from app.todo where source = 'outreach_stopped:press' and done_at is null)) from app.outreach_kind k where kind = 'press'), 'f|0/4|2|1');

-- the last look before a letter leaves. Fri Aug 8 2031
select test.o_read('partner'), test.o_read('shop');
select test.throws('all kinds together: 20 a day at most', $$select test.o_set('{"kind": "partner", "enabled": true, "daily_max": 12}'), test.o_set('{"kind": "shop", "enabled": true, "daily_max": 9}')$$, '%at most 20 letters a day%');
select test.o_set('{"kind": "partner", "enabled": true, "daily_max": 2}');
update app.outreach_kind set enabled_at = '2031-08-01 14:00+00' where kind = 'partner';
update app.outreach_contact set status = 'closed' where status in ('ready', 'sent');
select test.o_seen(test.o_add('partner', x || ' Tents', 'info@' || lower(x) || 'tents.test', 'https://' || lower(x) || 'tents.test')) from unnest(array['Uno', 'Dos', 'Tres', 'Quatro']) x;
update app.outreach_contact set proof_at = '2031-08-07 16:00+00', created_at = '2031-08-07 16:00+00' where status = 'ready';
select test.eq('two that day, as the number says', test.o_go('2031-08-08 15:00+00') + test.o_go('2031-08-08 15:05+00') + test.o_go('2031-08-08 15:10+00'), 2);
select app.outreach_run('2031-08-09 15:00+00');
select test.eq('a letter that still waits does not leave on Saturday', test.o_box(), '0/4');
select test.eq('on Monday they go, two at most', test.o_go('2031-08-11 14:30+00') + test.o_go('2031-08-11 14:31+00') + test.o_go('2031-08-11 14:32+00'), 2);
insert into test.o_known select 'Already a lead', c.organization, null, null from app.outreach_contact c join app.outreach_message m on m.contact_id = c.id where m.state = 'queued' order by m.created_at limit 1;
select app.outreach_run('2031-08-11 14:40+00');
select test.ok('one who became a lead while the letter waited is not written to', (select count(*) = 1 from app.outreach_contact where kind = 'partner' and status = 'held' and reason = 'Already a lead') and (select count(*) = 0 from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where c.reason = 'Already a lead' and m.state <> 'pulled'));
update app.notification_outbox set status = 'failed', last_error = 'refused' where template = 'outreach_letter' and status = 'queued';
select app.outreach_run('2031-08-11 21:30+00');
select test.ok('a letter that could not be sent is not shown as sent', exists (select 1 from app.outreach_contact where reason = 'The letter was not sent: refused' and status = 'held'));
-- three in a hundred returned, at least two
update app.outreach_contact set status = 'sent' where organization in ('Uno Tents', 'Dos Tents');
insert into app.outreach_message (contact_id, step, subject, body, state, sent_at, created_at) select id, 1, 's', 'b', 'sent', '2031-08-11 15:00+00', '2031-08-11 15:00+00' from app.outreach_contact where organization in ('Uno Tents', 'Dos Tents') on conflict (contact_id, step) do update set state = 'sent', mail_id = null;
select app.email_suppress('info@unotents.test', 'bounce'), app.email_suppress('info@dostents.test', 'bounce');
select app.outreach_run('2031-08-11 21:40+00');
select test.ok('too many returned letters stop the kind', (select not enabled and stopped_reason like '2 of % came back' from app.outreach_kind where kind = 'partner') and test.o_state('Uno Tents') = 'bounced|The email came back');

-- other words
select test.o_read('shop'), test.o_set('{"kind": "shop", "enabled": true, "daily_max": 1}');
select test.o_set(jsonb_build_object('kind', 'shop', 'letter', test.o_words(false) || ' Write to us.'));
select test.eq('other words switch a kind off until the new sample was read', (select enabled || '|' || (seen_at is null) from app.outreach_kind where kind = 'shop'), 'false|true');
update app.outreach_story set good_until = current_date - 1;
-- what the review of Jan 2 found. A kind of its own, Mon Sep 8 2031 and after
select test.throws('a subject that names nobody is refused: an answer from another address is known by it', $$update app.outreach_kind set subject = 'Tents for you' where kind = 'shop'$$, '%{{organization}} in the subject%');
select test.throws('20 letters a day is the top', $$select test.o_set('{"settings": {"total_max": 21}}')$$, '%total_max%');
select test.throws('a follow-up cannot be planned for later than it may leave', $$update app.outreach_kind set follow_up_days = 15 where kind = 'shop'$$, '%follow_up_days%');
update app.outreach_kind set enabled = false where true;
update app.outreach_contact set status = 'closed' where status in ('checking', 'ready', 'sent');
create function test.o_make(p_org text, p_mail text, p_page text, p_more jsonb default '{}') returns uuid language plpgsql as $$
declare v uuid := test.o_add('shop', p_org, p_mail, p_page, p_more);
begin perform test.o_seen(v); update app.outreach_contact set proof_at = '2031-09-07 16:00+00', created_at = '2031-09-07 16:00+00' where id = v; return v; end $$;
select test.o_read('shop'), test.o_set('{"kind": "shop", "enabled": true, "daily_max": 9}');
update app.outreach_kind set enabled_at = '2031-09-05 14:00+00' where kind = 'shop';
-- the claim: day, hours, number and whom we know, at the moment the sender takes it
select test.o_make('Kilo Tents', 'info@kilotents.test', 'https://kilotents.test'), test.o_make('Lima Tents', 'info@limatents.test', 'https://limatents.test'), test.o_make('Mike Tents', 'info@miketents.test', 'https://miketents.test');
select test.o_go('2031-09-08 14:30+00'), test.o_go('2031-09-08 14:31+00'), test.o_go('2031-09-08 14:32+00');
update app.outreach_kind set daily_max = 2 where kind = 'shop';
insert into test.o_known values ('Already a customer', null, 'sam@limatents.test', null);
select test.eq('the sender asks again for each letter: one who became a customer and one over the day''s number do not leave, nothing sent yet counts as sent', test.o_send('2031-09-08 14:33+00') || '|' || test.o_state('Lima Tents') || '|' || test.o_box(), 'yny|held|Already a customer|2/' || (select count(*) from app.notification_outbox where template = 'outreach_letter' and status = 'sent'));
select test.eq('asked again after a fault of the provider it still has its own place', test.o_send('2031-09-08 14:34+00'), 'yy');
update app.outreach_kind set daily_max = 1 where kind = 'shop';
select test.eq('two in one minute: the number of the day holds though neither is sent', test.o_send('2031-09-08 14:35+00'), 'ny');
update app.outreach_message set pulled_at = '2031-09-08 10:00+00' where state = 'pulled';
update app.outreach_kind set daily_max = 9 where kind = 'shop';
select test.o_go('2031-09-09 19:58+00');
select test.eq('one minute after closing it does not leave', replace(test.o_send('2031-09-09 20:00+00'), 'nn', 'n'), 'n');
update app.outreach_message set pulled_at = '2031-09-08 10:00+00' where state = 'pulled';
select test.o_go('2031-09-10 14:30+00'), test.o_go('2031-09-10 14:31+00');
select test.o_set('{"kind": "shop", "enabled": false}');
select test.ok('every other email may leave, one taken back may not', app.outreach_claim(gen_random_uuid()::text) and not app.outreach_claim((select mail_id from app.outreach_message where state = 'pulled' and mail_id is not null order by pulled_at desc limit 1)));
select test.o_set('{"kind": "shop", "enabled": true}');
update app.outreach_kind set enabled_at = '2031-09-05 14:00+00' where kind = 'shop';
update app.outreach_message set pulled_at = '2031-09-08 10:00+00' where state = 'pulled';
select test.o_go('2031-09-11 14:30+00'), test.o_go('2031-09-11 14:31+00'), test.o_send('2031-09-11 14:32+00'), test.o_sent('2031-09-11 14:33+00');
select app.outreach_run('2031-09-11 14:34+00');
select test.eq('both are written to in the end', test.o_state('Kilo Tents') || '|' || test.o_state('Mike Tents'), 'sent|sent');
-- answers from another address
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-kilo', 'sam.person@gmail.com', 'hi@tents.test', '[External] Re: Tents for Kilo Tents', 'Stop.', now(), 'waiting');
select test.eq('stop from a private address, with our subject: closed, and both addresses are on the stop list', test.o_state('Kilo Tents') || '|' || app._outreach_stopped('info@kilotents.test') || '|' || app._outreach_stopped('sam.person@gmail.com'), 'declined|Asked us to stop, or said no|unsubscribe|unsubscribe');
select app.inbound_mail_take(jsonb_build_object('message_id', 'o-mike', 'from', 'owner@holding.test', 'to', 'hi@tents.test', 'subject', 'About your email', 'body', 'Tell me more', 'received_at', now(), 'in_reply_to', '<x1@elsewhere> <' || (select 'provider-' || m.mail_id from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where c.organization = 'Mike Tents') || '@mail.provider.test>'));
select test.eq('an answer with another subject from another company is known by the email it answers', test.o_state('Mike Tents') || '|' || (app.outreach_answer('owner@holding.test', 'x') ->> 'organization'), 'replied|Mike Tents');
-- a gmail address on a website: the domain of the page is theirs too
select test.o_make('November Tents', 'novembertents@gmail.com', 'https://novembertents.test');
select test.o_go('2031-09-12 14:30+00'), test.o_sent('2031-09-12 14:31+00'), app.outreach_run('2031-09-12 14:32+00');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-nov', 'office@novembertents.test', 'hi@tents.test', 'Offers', 'Please stop emailing us.', now(), 'waiting');
select test.eq('stop from the domain of the page, whatever its subject: no follow-up, and the email itself stays a customer''s', test.o_state('November Tents') || '|' || app._outreach_stopped('novembertents@gmail.com') || '|' || (app.outreach_answer('office@novembertents.test', 'Offers') is null), 'declined|Asked us to stop, or said no|unsubscribe|true');
select test.o_go('2031-09-22 14:30+00');
select test.eq('and nobody of the four gets a second letter', (select count(*) from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where m.step = 2 and c.kind = 'shop'), 0::bigint);
-- the follow-up: 14 days at most
select test.o_make('Oscar Tents', 'info@oscartents.test', 'https://oscartents.test'), test.o_make('Papa Tents', 'info@papatents.test', 'https://papatents.test', '{"country": "US"}');
update app.outreach_contact set created_at = '2031-09-08 16:00+00' where organization = 'Papa Tents';
select test.o_go('2031-09-23 14:30+00'), test.o_sent('2031-09-23 14:31+00'), app.outreach_run('2031-09-23 14:32+00') as us \gset
select test.eq('a letter to the United States says that it is an advertisement, one to Canada does not have to', (:'us'::jsonb #>> '{letters,0,notice}') || '|' || (select count(*) from app.notification_outbox where template = 'outreach_letter' and html ~ 'advertisement'), 'This is an advertisement from Tent & Co|0');
select test.throws('without that line it does not enter the outbox', format($$select app.outreach_queue(%L)$$, test.o_draw(:'us', (:'us'::jsonb #> '{letters,0}') - 'notice')), '%does not show This is an advertisement%');
update app.outreach_kind set advert = false where kind = 'shop';
select test.ok('a question to an editor is none: no such line', app.outreach_run('2031-09-23 14:33+00') #>> '{letters,0,notice}' is null);
update app.outreach_kind set advert = true where kind = 'shop';
select test.ok('the sample shows that line, our website and how to reach us', (select s #>> '{footer,us_notice}' like 'This is an advertisement%' and s #>> '{footer,site}' = 'https://tents.test' and s #>> '{footer,reach}' = 'hello@tents.test, +1 416 555 0100' from app.outreach_sample('shop') s));
update app.outreach_contact set status = 'closed' where organization = 'Papa Tents';
select test.o_go('2031-10-07 14:31+00');
select test.eq('14 days later the follow-up is dropped', (select count(*) from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where m.step = 2 and c.organization = 'Oscar Tents'), 0::bigint);
select test.o_go('2031-10-07 14:20+00');
select test.o_send('2031-10-07 14:40+00') as gone \gset
select test.eq('made in time and held by the sender, it is dropped too', :'gone' || '|' || (select error from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where m.step = 2 and c.organization = 'Oscar Tents'), 'n|the first letter is too long ago');
-- a page with a foreign address or phone number
select test.o_add('shop', 'Quebec Maple Tents', 'info@mapletents.test', 'https://mapletents.test') as far \gset
select test.eq('a foreign phone number: held for a person', test.o_seen(:'far', '{"foreign": "+44 20 7946 0000"}') || '|' || test.o_state('Quebec Maple Tents'), 'held|held|A person decides: the page shows +44 20 7946 0000, outside Canada and the United States');
select test.throws('an agent does not decide it', format($$select app.outreach_save(test.id('staff:o_agent'), '{"id": "%s", "outcome": "ready"}')$$, :'far'), '%Admin decides this%');
select app.outreach_save(test.id('staff:o_admin'), jsonb_build_object('id', :'far', 'outcome', 'ready'));
select test.eq('an Admin says they are in Canada: ready, and a later look at the page does not ask again', test.o_state('Quebec Maple Tents'), 'ready');
update app.outreach_contact set status = 'checking' where id = :'far';
select test.eq('not asked twice', test.o_seen(:'far', '{"foreign": "+44 20 7946 0000"}'), 'ready');
select test.throws('one held for another reason is not let through', format($$select app.outreach_save(test.id('staff:o_admin'), '{"id": "%s", "outcome": "ready"}')$$, (select id from app.outreach_contact where organization = 'Beta News')), '%does not wait for a decision%');
-- forgotten
delete from app.inbound_mail where message_id = 'o-nov';
select app.outreach_forget('novembertents@gmail.com') as gone \gset
select test.eq('after "forget" nothing of the person is left, and their business stays stopped: by the address and by the page', (:'gone') || '|' || (select count(*) from app.outreach_contact where organization = 'November Tents') || '|' || app.outreach_block('other@novembertents.test', 'https://novembertents.test', 'November') || '|' || app.outreach_block('november@gmail.com', 'https://www.novembertents.test/new', 'November'),
  '1|0|On the stop list: we wrote to them before, or they asked us to stop|On the stop list: we wrote to them before, or they asked us to stop');
select test.o_make('Romeo Tents', 'info@romeotents.test', 'https://romeotents.test');
update app.outreach_contact set status = 'closed' where organization = 'Quebec Maple Tents';
select test.o_go('2031-10-08 14:30+00');
select app.outreach_forget('info@romeotents.test');
select test.eq('a letter that waits for somebody we forget does not leave', (select status from app.notification_outbox where to_address = 'info@romeotents.test'), 'suppressed');
select test.throws('a story whose sources are due is not offered', $$select test.o_add('press', 'Kappa News', 'news@kappanews.test', 'https://kappanews.test', '{"story": "tents"}')$$, '%choose one of the stories%');
select test.eq('recording that it was published keeps the address of the article', (app.outreach_save(test.id('staff:o_agent'), jsonb_build_object('id', :'eps', 'outcome', 'published', 'published_url', 'https://epsilonnews.test/tents')) ->> 'ok') || '|' || test.o_state('Epsilon News'), 'true|published|Asked us to stop');
select test.throws('the Sales agent records nothing of a kind that is not its own', format($$select app.outreach_save(test.id('staff:o_sagent'), '{"id": "%s", "outcome": "note", "note": "x"}')$$, :'eps'), '%Not yours%');
select app.outreach_forget('news@epsilonnews.test') as gone \gset
select test.eq('a person asks to be deleted: what we kept goes', :'gone' || '|' || (select count(*) from app.outreach_message where contact_id = :'eps'), '1|0');

-- nobody from outside
select test.eq('no browser role may call or read any of it', (select count(*) from pg_proc p cross join unnest(array['anon', 'authenticated']) r where p.pronamespace = 'app'::regnamespace and p.proname like any (array['outreach\_%', '\_outreach\_%', 'review\_asks%', '\_review\_%']) and has_function_privilege(r, p.oid, 'execute'))
  + (select count(*) from pg_class c cross join unnest(array['anon', 'authenticated']) r where c.relnamespace = 'app'::regnamespace and (c.relname like 'outreach\_%' or c.relname like 'review\_ask%') and c.relkind = 'r' and (has_table_privilege(r, c.oid, 'select') or not c.relrowsecurity)), 0::bigint);
select test.eq('every definer function has a fixed search path', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname like any (array['outreach\_%', '\_outreach\_%', 'review\_asks%', '\_review\_%']) and p.prosecdef and p.proconfig is null and p.proname not in ('_outreach_brand', '_outreach_known', '_outreach_known_name', '_outreach_elsewhere')), 0::bigint);

-- ================================================================ the words of each business pass the same rules
delete from app.outreach_message; delete from app.outreach_contact; delete from app.outreach_kind; delete from app.outreach_story;
\ir ../../outreach/seeds/ajar.sql
create table test.o_seed as select 'ajar' b, k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/boook.sql
insert into test.o_seed select 'boook', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/cleanguys.sql
insert into test.o_seed select 'cleanguys', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/zillions.sql
insert into test.o_seed select 'zillions', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/adrunners.sql
insert into test.o_seed select 'adrunners', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/buyback.sql
insert into test.o_seed select 'buyback', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/tokenrocket.sql
insert into test.o_seed select 'tokenrocket', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/piggybank.sql
insert into test.o_seed select 'piggybank', k.* from app.outreach_kind k;
select test.eq('each business has its first letters, all off', (select count(distinct b) || '|' || count(*) filter (where enabled) || '|' || min(n) from (select *, count(*) over (partition by b) n from test.o_seed) x), '8|0|2');
select test.ok('a standalone business names no other company', not exists (select 1 from test.o_seed where b = 'piggybank' and to_jsonb(o_seed) - 'b' <> '{}' and concat_ws(' ', letter, follow_up, who, reply_steps) ~* 'almash|ajar|boook|zillions|cleanguys|adrunners|buyback|tokenrocket'));
select test.ok('the letters name nobody at the company', not exists (select 1 from test.o_seed where concat_ws(' ', letter, follow_up) ~* '\m(founder|owner of (the )?company|my name)\M'));
delete from app.outreach_kind where true; delete from app.outreach_story where true;
