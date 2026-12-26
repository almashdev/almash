-- kit lead email: sent once through the outbox, kept on the lead, refused without an address, to a dead address or too often.
select test.suite('kit lead email');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-0000000e0001', 'rep@example.test', 'Rep One', 'sales') on conflict do nothing;
insert into app.lead (id, name, email) values ('00000000-0000-4000-8000-0000000e0011', 'Ann', ' Ann@Example.test '), ('00000000-0000-4000-8000-0000000e0012', 'No Mail', null), ('00000000-0000-4000-8000-0000000e0013', 'Dead', 'dead@example.test');
insert into app.email_suppression (address, reason) values ('dead@example.test', 'bounce') on conflict do nothing;
create function pg_temp.send(p_lead text, p_subject text, p_body text) returns text language plpgsql as $$
begin
  return app.lead_email_send('00000000-0000-4000-8000-0000000e0001', jsonb_build_object('id', '00000000-0000-4000-8000-0000000e00' || p_lead, 'subject', p_subject, 'body', p_body, 'html', '<p>x</p>', 'text', p_body))::text;
exception when others then return sqlerrm; end $$;
select test.eq('the first email goes out', pg_temp.send('11', E' Your\n question ', E'Hello,\r\n\r\nYes.'), '{"ok": true, "first": true}');
select test.eq('one transactional row, one line subject, to the lead', (select string_agg(to_address || '|' || subject || '|' || category || '|' || status, ',') from app.notification_outbox where to_address = 'ann@example.test'), 'ann@example.test|Your question|transactional|queued');
select test.eq('the lead keeps it, with its line breaks', (select status || '|' || message from app.lead where id = '00000000-0000-4000-8000-0000000e0011'), E'contacted|Your question: Hello,\n\nYes.');
select test.eq('Send tapped twice is one email', pg_temp.send('11', 'Your question', E'Hello,\n\nYes.') || (select count(*) from app.notification_outbox where to_address = 'ann@example.test'), '{"ok": true, "again": true}1');
select test.eq('a second, other email is not the first reply', pg_temp.send('11', 'Your question', 'One more thing.'), '{"ok": true, "first": false}');
select test.eq('no address', pg_temp.send('12', 'Hi', 'Hello'), 'This lead left no email address.');
select test.eq('an address that bounced', pg_temp.send('13', 'Hi', 'Hello'), 'Email to this address does not arrive. Reach them another way.');
select test.eq('a lead this person may not see', pg_temp.send('99', 'Hi', 'Hello'), 'That lead was not found.');
insert into app.staff (id, email, name, role) values ('00000000-0000-4000-8000-0000000e0002', 'money@example.test', 'Fin One', 'finance') on conflict do nothing;
do $$ begin
  perform app.lead_email_send('00000000-0000-4000-8000-0000000e0002', '{"id":"00000000-0000-4000-8000-0000000e0011","subject":"Hi","body":"Hello","html":"<p>x</p>","text":"Hello"}');
  perform test.ok('a role that does not work leads is refused', false);
exception when insufficient_privilege then perform test.ok('a role that does not work leads is refused', true); end $$;
select test.eq('an empty message or subject', pg_temp.send('11', 'Hi', E' \n ') || pg_temp.send('11', ' ', 'Hello'), 'Write a message of 2 to 20,000 characters.Write a subject of up to 200 characters.');
select count(pg_temp.send('11', 'n', 'Message ' || n)) from generate_series(1, 60) n;
select test.eq('at most 60 an hour', pg_temp.send('11', 'n', 'One too many'), 'That is a lot of emails in one hour. Wait a little, then send the next one.');
select test.eq('a visitor or a signed-in person never calls it', (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x,
  unnest(array['app.lead_email_send(uuid,jsonb)', 'app.lead_email_to(uuid,text)', 'app.lead_email_put(text,text,text,text)', 'app.lead_email_done(uuid,text,text,text)']) f), false);
-- an address that a lead who called says on the phone
create function pg_temp.add(p_lead text, p_email text, p_staff text default '1') returns text language plpgsql as $$
begin return app.lead_email_add(('00000000-0000-4000-8000-0000000e000' || p_staff)::uuid, jsonb_build_object('id', '00000000-0000-4000-8000-0000000e00' || p_lead, 'email', p_email))::text;
exception when others then return sqlerrm; end $$;
select test.eq('not an address', (select string_agg(distinct pg_temp.add('12', x), '|') from unnest(array['', 'noah', 'noah@', 'a b@example.test', 'noah@example', 'noah@ex..test', 'noah@example.test, ann@example.test', '<noah@example.test>']) x), 'That email address does not look right. Check it and type it again.');
select test.eq('an address that bounced is not saved', pg_temp.add('12', 'dead@example.test'), 'Email to this address does not arrive. Check the spelling, or ask for another one.');
select test.eq('Finance does not add one', pg_temp.add('12', 'noah@example.test', '2'), 'This is for sales staff.');
select test.eq('a missing address is added, in small letters; tapped twice is one change', pg_temp.add('12', ' Noah@Example.test ') || pg_temp.add('12', 'noah@example.test') || (select email from app.lead where id = '00000000-0000-4000-8000-0000000e0012'), '{"ok": true}{"ok": true, "again": true}noah@example.test');
select test.eq('an address that is there stays', pg_temp.add('12', 'other@example.test') || (select email from app.lead where id = '00000000-0000-4000-8000-0000000e0012'), 'This lead has an email address already. Load the page again.noah@example.test');
select test.eq('a visitor or a signed-in person never adds one', (select bool_or(has_function_privilege(x, f, 'execute')) from unnest(array['anon', 'authenticated']) x, unnest(array['app.lead_email_add(uuid,jsonb)', 'app.lead_email_added(uuid,text,text)']) f), false);
delete from app.notification_outbox where to_address = 'ann@example.test';
delete from app.lead where id::text like '00000000-0000-4000-8000-0000000e00%';
delete from app.email_suppression where address = 'dead@example.test';
