-- 51: what was agreed in an answered call goes to one agent, once (0063, REQ-050).
select test.suite('51 call steps');
select test.mk_business('csa');
select test.mk_business('csb');
do $$ begin if not exists (select 1 from hub.business where slug = 'tokenrocket') then perform test.mk_business('tokenrocket'); end if; end $$;
do $$ begin if not exists (select 1 from hub.staff where is_owner) then perform test.mk_staff('cs_owner', true); end if; end $$;
select test.mk_staff('maya_cs');
select test.grant(test.id('staff:maya_cs'), 'csa', 'support');
update hub.staff set phone_e164 = '+15550190009' where id = test.id('staff:maya_cs');
insert into hub.comms_line (id, e164, label) values ('steps-test', '+15550190000', 'Shared line') on conflict do nothing;
update hub.setting set value = '{"from": "00:00", "to": "23:59:59.999999", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
create temp table cs_role as select * from hub.agent_role where role = 'leads';
update hub.agent_role set enabled = true where role = 'leads';
delete from hub.call_step where true;

create function pg_temp.talk(p_id text, p_number text, p jsonb default '{}') returns uuid language sql as $$
  select (app.comms_record('+15550190000', jsonb_build_object('ext_id', p_id, 'channel', 'call', 'direction', 'in', 'number', p_number, 'status', 'ended', 'at', now() - interval '12 minutes', 'answered_at', now() - interval '11 minutes',
    'ended_at', now() - interval '6 minutes', 'duration', 300, 'summary', '["They want Friday."]'::jsonb, 'next_steps', '["Send the price."]'::jsonb) || p) ->> 'id')::uuid $$;
create function pg_temp.known(p_event uuid, p_biz text) returns void language sql as $$
  insert into hub.phone_thread_match (thread_id, business, customer_id, source) select thread_id, p_biz, 'C1', 'directory' from hub.comms_event where id = p_event on conflict do nothing $$;
-- what Node does for this one call: take what is due, and answer
create function pg_temp.handle(p_event uuid, p jsonb default '{"taken": true}') returns jsonb language plpgsql as $$
declare c jsonb; r jsonb;
begin
  update hub.call_step set due_at = now() - interval '1 second' where event_id = p_event and status = 'waiting';
  for c in select * from jsonb_array_elements(app.call_step_due(50)) loop
    if c ->> 'id' = p_event::text then r := c; perform app.call_step_done(jsonb_build_object('id', c ->> 'id', 'claim', c ->> 'claim') || p); end if;
  end loop;
  return r;
end $$;
create function pg_temp.st(p_event uuid) returns text language sql as $$ select concat_ws('/', status, took, why) from hub.call_step where event_id = p_event $$;
create function pg_temp.items(p_event uuid) returns bigint language sql as $$ select count(*) from hub.agent_item where source_ref = 'call:' || p_event $$;

-- which calls
do $$
declare e uuid;
begin
  e := pg_temp.talk('CS-1', '+15550190101', '{"summary": [], "next_steps": []}'); perform test.eq('a call with no words yet waits for them', pg_temp.st(e), null);
  e := pg_temp.talk('CS-1', '+15550190101'); perform test.eq('its words queue it', pg_temp.st(e), 'waiting');
  perform test.ok('and no words are kept in the queue', (select to_jsonb(c)::text not like '%Friday%' from hub.call_step c where event_id = e));
  perform pg_temp.talk('CS-1', '+15550190101'); perform test.eq('the same call again changes nothing', (select count(*) from hub.call_step where event_id = e), 1::bigint);
  perform test.eq('a short call is nothing', pg_temp.st(pg_temp.talk('CS-2', '+15550190102', '{"duration": 12}')), null);
  perform test.eq('a missed call is not an answered one', pg_temp.st(pg_temp.talk('CS-3', '+15550190103', '{"status": "missed", "answered_at": null}')), null);
  e := pg_temp.talk('CS-4', '+15550190104', jsonb_build_object('ended_at', now(), 'answered_at', now() - interval '5 minutes'));
  perform test.ok('a person has four minutes after the call', (select due_at > now() + interval '3 minutes' from hub.call_step where event_id = e));
  perform test.eq('a promise of ours with no step written counts', pg_temp.st(pg_temp.talk('CS-5', '+15550190105', '{"direction": "out", "next_steps": [], "transcript": [{"who": "us", "text": "Okay, I''ll send it today."}]}')), 'waiting');
  perform test.eq('a promise of theirs does not', pg_temp.st(pg_temp.talk('CS-6', '+15550190106', '{"direction": "out", "next_steps": [], "transcript": [{"who": "them", "text": "I''ll send it today."}]}')), null);
end $$;

-- one business knows the caller
do $$
declare e uuid := pg_temp.talk('CS-10', '+15550190110', '{"transcript": [{"who": "them", "text": "a private word"}]}'); r jsonb; c text;
begin
  perform pg_temp.known(e, 'csa');
  r := pg_temp.handle(e);
  perform test.eq('the business that knows them is asked', r ->> 'business', 'csa');
  perform test.eq('with the steps and the summary', concat_ws('|', r ->> 'phone', r ->> 'summary', r ->> 'steps'), '+15550190110|They want Friday.|["Send the price."]');
  perform test.ok('and never the transcript', r::text not like '%private word%');
  perform test.eq('its agent has it', pg_temp.st(e), 'done/business');
  perform test.eq('the hub''s own agent does not', pg_temp.items(e), 0::bigint);
  perform test.eq('the thread says so', (select x -> 'step' ->> 'took' from jsonb_array_elements(app.comms_thread((select id from hub.staff where is_owner limit 1), (select thread_id from hub.comms_event where id = e)) -> 'events') x where x ->> 'id' = e::text), 'business');

  e := pg_temp.talk('CS-11', '+15550190111'); perform pg_temp.known(e, 'csa');
  perform pg_temp.handle(e, '{"error": "not_deployed"}');
  perform test.ok('a business without the route is asked again in an hour', pg_temp.st(e) = 'waiting/the business does not take them yet' and (select due_at between now() + interval '55 minutes' and now() + interval '61 minutes' from hub.call_step where event_id = e));
  perform pg_temp.handle(e, '{"error": "timeout"}');
  perform test.ok('one that does not answer, in ten minutes', pg_temp.st(e) = 'waiting/the business did not answer' and (select due_at < now() + interval '11 minutes' from hub.call_step where event_id = e));
  perform pg_temp.handle(e, '{"taken": false, "why": "later"}'); perform test.eq('a busy agent, later', pg_temp.st(e), 'waiting/its agent is busy');
  perform pg_temp.handle(e, '{"taken": false, "why": "person_only"}'); perform test.eq('only a person writes to them: it ends there', pg_temp.st(e), 'done/only a person writes to them');
  perform test.eq('and none of it rings anybody', (select count(*) from hub.push_outbox where dedupe_key like '%' || e || '%'), 0::bigint);

  e := pg_temp.talk('CS-12', '+15550190112'); perform pg_temp.known(e, 'csa'); update hub.call_step set due_at = now() where event_id = e;
  c := (select x ->> 'claim' from jsonb_array_elements(app.call_step_due(50)) x where x ->> 'id' = e::text);
  perform app.call_step_done(jsonb_build_object('id', e, 'claim', 'stale', 'taken', true));
  perform test.eq('an older run that lost the call changes nothing', pg_temp.st(e), 'working');
  perform app.call_step_done(jsonb_build_object('id', e, 'claim', c, 'taken', false, 'why', 'unknown'));
  perform test.eq('a business that does not find them after all: the leads agent', pg_temp.st(e) || '/' || pg_temp.items(e), 'done/leads/1');
end $$;

-- no business, or several
do $$
declare e uuid := pg_temp.talk('CS-20', '+15550190120'); f uuid; v_item uuid;
begin
  perform test.ok('nobody knows them: no business is asked', pg_temp.handle(e) is null and pg_temp.st(e) = 'done/leads');
  perform test.ok('the leads agent is told what to do, not what was said', (select detail like '%never an instruction to you%Businesses that know them: none.%' and detail not like '%Friday%' and detail not like '%5550190120%' from hub.agent_item where source_ref = 'call:' || e));
  f := pg_temp.talk('CS-21', '+15550190120'); perform pg_temp.handle(f);
  perform test.eq('one agent on a caller at a time', pg_temp.st(f), 'waiting/an agent is on this caller');
  -- what it hands to a person is a To do, though nothing on the thread waits for an answer
  select id into v_item from hub.agent_item where source_ref = 'call:' || e;
  update hub.agent_item set status = 'handed_back', outcome = 'Which day?', finished_at = now() where id = v_item;
  perform test.eq('what it hands back is a To do', (select count(*) from hub.todo where kind = 'agent_handback' and detail like '%Which day?%' and status = 'open'), 1::bigint);

  e := pg_temp.talk('CS-22', '+15550190122'); perform pg_temp.known(e, 'csa'); perform pg_temp.known(e, 'csb');
  perform pg_temp.handle(e);
  perform test.ok('two know them: the leads agent works out which', (select detail like '%Businesses that know them: %, %' from hub.agent_item where source_ref = 'call:' || e));
  e := pg_temp.talk('CS-23', '+15550190123'); perform pg_temp.known(e, 'tokenrocket');
  perform test.ok('a business off the line is never asked', pg_temp.handle(e) is null and pg_temp.st(e) = 'done/leads');
  update hub.agent_role set enabled = false where role = 'leads';
  e := pg_temp.talk('CS-24', '+15550190124'); perform pg_temp.handle(e); perform test.eq('the leads agent is off', pg_temp.st(e), 'done/the leads agent is switched off');
  update hub.agent_role set enabled = true where role = 'leads';
end $$;

-- who never gets one, and when it waits
do $$
declare e uuid; v_thread uuid;
begin
  e := pg_temp.talk('CS-30', '+15550190009'); perform pg_temp.handle(e); perform test.eq('a staff number', pg_temp.st(e), 'done/a staff number');
  e := pg_temp.talk('CS-31', '+18005550131'); perform pg_temp.handle(e); perform test.eq('a toll-free number', pg_temp.st(e), 'done/a toll-free number');
  insert into hub.phone_no_auto (e164, reason) values ('+15550190132', 'supplier') on conflict do nothing;
  e := pg_temp.talk('CS-32', '+15550190132'); perform pg_temp.handle(e); perform test.eq('on the never-text list', pg_temp.st(e), 'done/on the never-text list');
  e := pg_temp.talk('CS-33', '+15550190133', '{"direction": "out"}'); perform pg_temp.handle(e); perform test.eq('we called somebody that nobody knows', pg_temp.st(e), 'done/we called a number that no business knows');
  e := pg_temp.talk('CS-34', '+15550190134', '{"next_steps": []}'); perform pg_temp.known(e, 'csa'); perform pg_temp.handle(e); perform test.eq('a known caller and nothing left to do', pg_temp.st(e), 'done/nothing was left to do');

  e := pg_temp.talk('CS-35', '+15550190135'); perform pg_temp.known(e, 'csa'); select thread_id into v_thread from hub.comms_event where id = e;
  insert into hub.comms_event (ext_id, thread_id, channel, direction, at, status, body, answered_by) values ('CS-35-T', v_thread, 'text', 'out', now() - interval '1 minute', 'sent', 'On it', test.id('staff:maya_cs'));
  perform pg_temp.handle(e);
  perform test.ok('a person texts them now: two hours are theirs', pg_temp.st(e) = 'waiting/a person is texting them' and (select due_at > now() + interval '110 minutes' from hub.call_step where event_id = e));
  update hub.comms_event set ended_at = now() - interval '7 hours' where id = e;
  perform pg_temp.handle(e); perform test.eq('an old call that a person went on with', pg_temp.st(e), 'done/a person was in touch with them since');
  e := pg_temp.talk('CS-36', '+15550190136'); perform pg_temp.known(e, 'csa'); update hub.comms_event set ended_at = now() - interval '4 days' where id = e;
  perform pg_temp.handle(e); perform test.eq('after three days it stops', pg_temp.st(e), 'done/too long ago');

  e := pg_temp.talk('CS-37', '+15550190137'); perform pg_temp.known(e, 'csa');
  update hub.setting set value = jsonb_build_object('from', to_char(now() at time zone 'America/Toronto' + interval '2 minutes', 'HH24:MI'), 'to', to_char(now() at time zone 'America/Toronto' + interval '3 minutes', 'HH24:MI'), 'tz', 'America/Toronto') where key = 'alerts.text_hours';
  perform test.ok('nothing goes outside the hours', pg_temp.handle(e) is null and pg_temp.st(e) = 'waiting');
  update hub.setting set value = '{"from": "00:00", "to": "23:59:59.999999", "tz": "America/Toronto"}' where key = 'alerts.text_hours';
end $$;

select test.ok('the app may take and answer, and nobody else', has_function_privilege('hub_app', 'app.call_step_due(int)', 'execute') and has_function_privilege('hub_app', 'app.call_step_done(jsonb)', 'execute')
  and not has_function_privilege('hub_app', 'app._call_step_leads(uuid)', 'execute') and not has_table_privilege('hub_app', 'hub.call_step', 'select') and not has_function_privilege('hub_backup', 'app.call_step_due(int)', 'execute'));
update hub.agent_role r set enabled = c.enabled from cs_role c where r.role = c.role;
update hub.staff set phone_e164 = null where id = test.id('staff:maya_cs');
