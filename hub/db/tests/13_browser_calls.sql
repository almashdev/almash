-- 13: calls in the browser on the shared line (0011, from the reference platform's 2790): only staff on the line call,
-- a business's call intent is for one of its own staff and is placed once, the number reaches only the person who
-- placed the call, incoming calls ring the browsers online, never a staff member's own number.
select test.suite('13 browser calls');
select test.mk_business('vca');
select test.mk_business('vcb');
select test.mk_staff('vc_owner', true);
select test.mk_staff('vc_cs');
select test.mk_staff('vc_other');
select test.mk_staff('vc_none');
select test.grant(test.id('staff:vc_cs'), 'vca', 'support');
select test.grant(test.id('staff:vc_other'), 'vcb', 'support');
select app.comms_line_save(test.id('staff:vc_owner'), 'main', '+16475550000', 'Shared line');

set role hub_app;
select test.eq('the settings carry the shared line as caller ID and no forward by default', app.voice_settings() ->> 'caller_id', '+16475550000');
select test.ok('nobody to forward to unless an Admin sets one', app.voice_settings() ->> 'forward_to' is null);
select test.throws('a person not on the line gets no phone', format('select app.voice_presence(%L, true)', test.id('staff:vc_none')), 'do not work the shared line');
select test.eq('staff on the line ring', app.voice_presence(test.id('staff:vc_cs'), true) ->> 'ring', 'true');
select test.eq('an incoming call rings the browser online, by identity only',
  app.voice_ring('+14165550142') -> 'ring' -> 0 ->> 'identity', 'staff_' || replace(test.id('staff:vc_cs')::text, '-', ''));
select test.eq('the caller is shown by number when the directory has no name', app.voice_ring('+14165550142') -> 'ring' -> 0 ->> 'who', '+14165550142');
select app.voice_presence(test.id('staff:vc_cs'), false);
select test.eq('a closed page rings nobody', jsonb_array_length(app.voice_ring('+14165550142') -> 'ring'), 0);

-- a call typed on the hub
select test.throws('a bad number is refused', format('select app.voice_call_start(%L, ''{"number":"4165550142"}'')', test.id('staff:vc_cs')), 'not valid');
select app.voice_call_start(test.id('staff:vc_cs'), '{"number":"+14165550142","name":"Sam"}') ->> 'id' as call1 \gset
select test.ok('a call from the hub starts', :'call1' <> '');
select test.eq('the client webhook gets the number for the person who placed it', app.voice_call_get(:'call1', test.id('staff:vc_cs')) ->> 'to', '+14165550142');
select test.ok('and never for another staff member', app.voice_call_get(:'call1', test.id('staff:vc_other')) is null);
select app.voice_call_event(:'call1', '{"kind":"connected","call_sid":"CA0123456789abcdef0123456789abcdef"}');
select app.voice_call_event(:'call1', '{"kind":"dial","status":"completed","duration":"42","outcome":"connected"}');
select test.ok('a connected call cannot be dialled again', app.voice_call_get(:'call1', test.id('staff:vc_cs')) is null);
reset role;
select test.eq('the call is on the number''s one thread, answered by the person who placed it',
  (select e.status || ':' || (e.answered_by = test.id('staff:vc_cs'))::text from hub.comms_event e join hub.phone_thread t on t.id = e.thread_id where t.e164 = '+14165550142' and e.ext_id like 'voice:%'), 'ended:true');
set role hub_app;

-- a business's intent
select test.throws('a business cannot ask for a call by someone who does not work it',
  format('select app.voice_intent_create(''vca'', %L)', jsonb_build_object('to', '+14165550188', 'staff_id', test.id('staff:vc_other'))), 'does not work this business');
select app.voice_intent_create('vca', jsonb_build_object('to', '+14165550188', 'staff_id', test.id('staff:vc_cs'), 'about', jsonb_build_object('kind', 'job', 'id', 'J-1'), 'name', 'Robin')) ->> 'id' as intent1 \gset
select test.ok('a business asks for a call by its own staff', :'intent1' <> '');
select test.ok('only that person sees the intent', app.voice_intent_get(test.id('staff:vc_other'), :'intent1') is null);
select test.eq('who sees it open', app.voice_intent_get(test.id('staff:vc_cs'), :'intent1') ->> 'open', 'true');
select test.throws('another person cannot place it', format('select app.voice_call_start(%L, %L)', test.id('staff:vc_other'), jsonb_build_object('intent', :'intent1')), 'not yours');
select test.eq('the intent is placed by its person, tagged with the business', app.voice_call_start(test.id('staff:vc_cs'), jsonb_build_object('intent', :'intent1')) ->> 'who', 'Robin');
select test.throws('and only once', format('select app.voice_call_start(%L, %L)', test.id('staff:vc_cs'), jsonb_build_object('intent', :'intent1')), 'already placed');
reset role;
update hub.voice_call set status = 'intent', intent_expires_at = now() - interval '1 minute' where to_e164 = '+14165550188';
set role hub_app;
select test.eq('the tick expires intents nobody placed', (app.voice_clean() ->> 'expired')::int, 1);
reset role;
update hub.setting set value = 'false' where key = 'voice.calls';
set role hub_app;
select test.throws('calls off: nothing starts', format('select app.voice_call_start(%L, ''{"number":"+14165550142"}'')', test.id('staff:vc_cs')), 'off');
select test.eq('calls off: an incoming call rings nobody', app.voice_ring('+14165550142') ->> 'enabled', 'false');
reset role;
update hub.setting set value = 'true' where key = 'voice.calls';
