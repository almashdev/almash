-- kit: an agent always answers (REQ-050): the fixed text, "done" that is not done, the pause, a second message, a person's decision, and
-- words that give something away, tell people to wait or say that nobody is here.
select test.suite('kit agents always answer');
select test.mk_staff('AnAdmin', 'admin'), test.mk_staff('AnSales', 'sales');
delete from app.agent_item; delete from app.todo where source like 'agent_handback:%'; delete from app.agent_role;
create table app.an_chat (id text primary key, waits_from bigint, late boolean not null default true, last_text text, times int not null default 0);
grant all on app.an_chat to kit_owner;
insert into app.an_chat values ('k1', 100), ('k2', 200), ('k3', 300), ('k4', 400), ('k5', 500), ('k6', 600);
create or replace function app._agent_own(p_staff uuid, p_name text, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  case p_name
    when 'read' then return (select jsonb_build_object('id', c.id, 'text', 'Can I get a refund?') from app.an_chat c where c.id = p ->> 'id');
    when 'facts' then return jsonb_build_object('text', 'Cancel 7 days before the job and you get a full refund. We charge your card when the job is done.');
    when 'write' then
      if p ->> 'id' = 'k5' then raise exception 'This chat is closed.'; end if;
      update app.an_chat set waits_from = null, last_text = p ->> 'text', times = times + 1 where id = p ->> 'id'; return jsonb_build_object('ok', true);
    else raise exception 'That action is not available.' using errcode = '42883';
  end case;
end $$;
create or replace function app._agent_work(p_role text) returns table (source text, ref text, kind text, title text, detail text, priority integer) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select 'inbox', case when c.id = 'k6' then 'form:' else 'chat:' end || c.id || '@' || c.waits_from, 'chat', 'Chat ' || c.id || ' waits', 'Open it with read, id ' || c.id, 2
    from app.an_chat c where p_role = 'sales' and c.waits_from is not null and (c.late or app._agent_chat_wait(false) < interval '0') $$;
create or replace function app._agent_people(p_ref text) returns text[] language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select null::text[] $$;
select app._agent_seed(jsonb_build_object('business', 'Kit', 'rules', 'Be kind.', 'roles', jsonb_build_array(jsonb_build_object('role', 'sales', 'label', 'Sales', 'brief', repeat('Answer the lead. ', 5), 'tools', '[
  {"tool": "read", "call": "own_read", "name": "read", "about": "Reads the chat", "params": {"id": {}}, "required": ["id"], "tag": "chat"},
  {"tool": "facts", "call": "own_read", "name": "facts", "about": "Our facts", "tag": "facts"},
  {"tool": "chat_reply", "call": "own_do", "name": "write", "about": "Answers the chat", "params": {"id": {}, "text": {}}, "required": ["id", "text"], "needs": ["chat"], "body_key": "text", "target_key": "id"}]'::jsonb))));
select app._agent_setup_make(jsonb_build_object('sales', repeat('d', 64)));
create or replace function app._agent_trained(p_role text) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select true $$;
select app._agent_switch('sales', true);
create function pg_temp.an(p_op text, p jsonb default '{}') returns jsonb language sql as $$ select app.agent_op(repeat('d', 64), p_op, p) $$;
create function pg_temp.at(p_chat text) returns text language sql as $$ -- the item of this chat, running
  update app.agent_item set status = 'running', claimed_at = now(), attempts = 1 where split_part(source_ref, '@', 1) = 'chat:' || p_chat and status = 'queued' returning id::text $$;
create function pg_temp.do_(p_id text, t text, p jsonb default '{}', c boolean default false) returns jsonb language sql volatile as $$ select pg_temp.an('call', jsonb_build_object('id', p_id, 'tool', t, 'args', p, 'confirm', c)) $$;
create function pg_temp.fin(p_id text, r text, p_customer text default null) returns text language sql volatile as $$ select pg_temp.an('finish', jsonb_build_object('id', p_id, 'result', r, 'summary', 'Looked.', 'customer', p_customer)) ->> 'status' $$;
create function pg_temp.todos(p_chat text) returns bigint language sql as $$ select count(*) from app.todo where source = 'agent_handback:sales:chat:' || p_chat and done_at is null $$;
update app.agent_setting set swept_at = null;
select test.eq('six wait, six are queued', pg_temp.an('sweep') ->> 'queued', '6');
-- a hand-back
select pg_temp.fin(pg_temp.at('k1'), 'hand_back');
select test.ok('a hand-back without an answer still answers them', (select last_text from app.an_chat where id = 'k1') like 'Thank you for your message. We have it, and a person%');
select test.eq('and a person gets it', pg_temp.todos('k1'), 1::bigint);
select app._agent_handbacks_tick(now() + interval '1 hour');
select test.eq('the fixed text is no answer: the To do stays', pg_temp.todos('k1'), 1::bigint);
-- done, with nothing sent
select test.eq('done is not done while they wait', pg_temp.fin(pg_temp.at('k2'), 'done'), 'handed_back');
select test.eq('they are told, once', (select times from app.an_chat where id = 'k2'), 1);
select test.eq('and a person gets it too', pg_temp.todos('k2'), 1::bigint);
-- a real answer
create temp table an_id as select pg_temp.at('k3') as id;
select pg_temp.do_(id, 'read', '{"id": "k3"}') from an_id;
select pg_temp.do_(id, 'chat_reply', '{"id": "k3", "text": "Yes, we do that. Pick a day on our page."}') from an_id;
select test.eq('an answer goes out', pg_temp.do_(id, 'chat_reply', '{"id": "k3", "text": "Yes, we do that. Pick a day on our page."}', true) #>> '{result,ok}', 'true') from an_id;
select test.eq('then done is done', pg_temp.fin(id, 'done', 'answered'), 'done') from an_id;
select test.eq('with no second text', (select times from app.an_chat where id = 'k3'), 1);
-- they write again at once: nobody waits 12 hours, and a moment ago counts at the end
update app.an_chat set waits_from = 900 where id = 'k1'; update app.agent_setting set swept_at = null;
select test.eq('who writes again after a hand-back is queued at once', pg_temp.an('sweep') ->> 'queued', '1');
update app.an_chat set waits_from = 901, late = false where id = 'k1';
select test.eq('done is not done for who wrote a moment ago', pg_temp.fin(pg_temp.at('k1'), 'done'), 'handed_back');
select test.eq('the fixed text goes once in 12 hours', (select times from app.an_chat where id = 'k1'), 1);
select test.eq('one To do for the conversation', pg_temp.todos('k1'), 1::bigint);
insert into app.agent_item (role, source, source_ref, title, status, finished_at) select 'sales', 'inbox', 'chat:k1@' || g, 'Chat', 'done', now() from generate_series(1, 6) g;
update app.an_chat set waits_from = 950, late = true where id = 'k1'; update app.agent_setting set swept_at = null;
select test.eq('eight runs a day are enough for one conversation', pg_temp.an('sweep') ->> 'queued', '0');
select test.eq('no answer needed is taken at its word', pg_temp.fin(pg_temp.at('k4'), 'done', 'no_answer_needed'), 'done');
-- where the text cannot go, the person still gets it
select pg_temp.fin(pg_temp.at('k5'), 'failed');
select test.eq('a refusal of the site stops nothing: the To do opens', pg_temp.todos('k5'), 1::bigint);
-- a pause
insert into app.an_chat values ('k7', 700), ('k8', 800); update app.agent_setting set swept_at = null; select pg_temp.an('sweep');
select test.eq('a pause tells everybody who waits', pg_temp.an('pause_hold', '{"why": "the limit of the day is used."}') ->> 'held', '3');
select test.eq('each of them got the text', (select sum(times)::int from app.an_chat where id in ('k7', 'k8')), 2);
select test.ok('a wait with no plain message is left to a person', exists (select 1 from app.todo where source = 'agent_handback:sales:form:k6' and done_at is null));
insert into app.agent_item (role, source, source_ref, title, status, finished_at) values ('sales', 'routine', 'later', 'Later', 'done', now() + interval '1 minute');
select app._agent_handbacks_tick(now() + interval '2 minutes');
select test.eq('they go back to the agents after it', (select count(*) from app.agent_item where status = 'queued' and source_ref ~ ':k[678]@'), 3::bigint);
select test.eq('done with only the fixed text sent is not done', pg_temp.fin(pg_temp.at('k7'), 'done'), 'handed_back');
-- a site whose own code sends the email behind a reply gets it, once
select test.eq('no email waits where the database sends it', pg_temp.an('held') -> 'mails', '[]'::jsonb);
create or replace function app._agent_hold_mail(p_answer jsonb) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$ select p_answer is not null $$;
insert into app.an_chat values ('k10', 1000); update app.agent_setting set swept_at = null; select pg_temp.an('sweep');
select pg_temp.fin(pg_temp.at('k10'), 'hand_back');
create temp table an_mail as select pg_temp.an('held') -> 'mails' as m;
select test.eq('the email of the fixed text goes to the site', (select m #>> '{0,tool}' || ' ' || (m #>> '{0,args,id}') || ' ' || jsonb_array_length(m) || ' ' || (m #>> '{0,args,text}' = app._agent_hold_text()) from an_mail), 'chat_reply k10 1 true');
select test.eq('and only once', pg_temp.an('held') -> 'mails', '[]'::jsonb);
create or replace function app._agent_hold_mail(p_answer jsonb) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$ select false $$;
-- three stops
update app.agent_item set status = 'running', attempts = 3, claimed_at = now() - interval '1 hour' where source_ref like 'chat:k8@%';
update app.an_chat set waits_from = 801 where id = 'k8'; delete from app.agent_call where tool = 'holding' and target = 'k8';
select pg_temp.an('next', '{"max_priority": 1}');
select test.eq('three stops answer them too', (select times from app.an_chat where id = 'k8'), 2);
select test.eq('and open the To do', pg_temp.todos('k8'), 1::bigint);
-- a person decided
create temp table an_back as select id::text from app.agent_item where source_ref = 'chat:k2@200';
select test.throws('another role has no say', $$select app.agent_desk_do(test.mk_staff('AnOther', 'finance'), 'answer', jsonb_build_object('id', (select id from an_back), 'note', 'Yes, on Monday'))$$, null);
select test.throws('a decision has words', $$select app.agent_desk_do(test.id('staff:AnSales'), 'answer', jsonb_build_object('id', (select id from an_back), 'note', ' '))$$, 'what you decided');
select app.agent_desk_do(test.id('staff:AnSales'), 'answer', jsonb_build_object('id', (select id from an_back), 'note', 'Yes, we can come on Monday'));
select test.eq('the To do is closed', pg_temp.todos('k2'), 0::bigint);
select test.ok('the agent gets the decision', (select detail like 'A person of our team decided: Yes, we can come on Monday%Never quote%Open it with read, id k2' and priority = 1 from app.agent_item where source_ref like 'chat:k2@decided-%'));
select test.eq('and must tell them: done alone does not end it', pg_temp.fin(pg_temp.at('k2'), 'done'), 'handed_back');
select test.throws('only a hand-back takes one', $$select app.agent_desk_do(test.id('staff:AnAdmin'), 'answer', jsonb_build_object('id', (select id from an_id), 'note', 'Yes'))$$, 'handed back');
-- only a person writes to them
select test.throws('another role cannot take it over', $$select app.agent_desk_do(test.id('staff:AnOther'), 'person_only', jsonb_build_object('id', (select id from an_back)))$$, null);
select app.agent_desk_do(test.id('staff:AnSales'), 'person_only', jsonb_build_object('id', (select id from an_back)));
select test.ok('the page shows it', (select bool_or((i ->> 'person_only')::boolean and i ->> 'id' = (select id from an_back)) from jsonb_array_elements(app.agent_overview(test.id('staff:AnAdmin')) -> 'items') i));
select test.throws('no agent answers for them', $$select app.agent_desk_do(test.id('staff:AnSales'), 'answer', jsonb_build_object('id', (select id from an_back), 'note', 'Yes'))$$, 'Only a person writes');
create temp table an_n as select count(*) as n from app.agent_item where source_ref like 'chat:k2@%';
update app.an_chat set waits_from = 950 where id = 'k2'; update app.agent_setting set swept_at = null;
select app._agent_sweep(now());
select test.eq('and no agent gets their next message', (select count(*) from app.agent_item where source_ref like 'chat:k2@%'), (select n from an_n));
select app.agent_desk_do(test.id('staff:AnSales'), 'agents_again', jsonb_build_object('id', (select id from an_back)));
select test.eq('until it is taken off', (select count(*) from app.agent_person_only), 0::bigint);
update app.agent_setting set swept_at = null; select app._agent_sweep(now());
select test.eq('then an agent gets it', (select count(*) from app.agent_item where source_ref = 'chat:k2@950'), 1::bigint);
-- a run about something else writes to nobody kept for a person
insert into app.agent_person_only (conv) values ('chat:k2');
select test.ok('nor may another run write to them', pg_temp.do_(pg_temp.at('k2'), 'chat_reply', '{"id": "k2", "text": "Yes, we clean windows."}')::text like '%Only a person writes to them%');
delete from app.agent_person_only where conv = 'chat:k2';
select pg_temp.fin((select id::text from app.agent_item where source_ref = 'chat:k2@950'), 'hand_back');
-- the budget is used while a run was cut off
update app.an_chat set waits_from = 960 where id = 'k4'; update app.agent_setting set swept_at = null; select app._agent_sweep(now());
select pg_temp.at('k4');
update app.agent_item set claimed_at = now() - interval '2 hours' where source_ref = 'chat:k4@960';
select pg_temp.an('pause_hold', '{"why": "later."}');
select test.eq('a run cut off before the pause goes to a person too', (select status from app.agent_item where source_ref = 'chat:k4@960'), 'handed_back');
-- the limit of a conversation
insert into app.agent_item (role, source, source_ref, kind, title, status, finished_at) select 'sales', 'inbox', 'chat:k9@' || g, 'chat', 'x', 'done', now() from generate_series(1001, 1008) g;
insert into app.an_chat values ('k9', 1009); update app.agent_setting set swept_at = null; select app._agent_sweep(now());
select test.eq('over the limit of a day a person takes it', (select status || ', ' || attempts from app.agent_item where source_ref = 'chat:k9@1009'), 'handed_back, 0');
select test.eq('with a To do', pg_temp.todos('k9'), 1::bigint);
-- a person answered after the fixed text
update app.agent_item set finished_at = now() - interval '1 hour' where source_ref = 'chat:k9@1009';
select app._agent_handbacks_tick(now());
select test.eq('the fixed text alone does not close it', pg_temp.todos('k9'), 1::bigint);
create or replace function app._agent_person_wrote(p_conv text, p_since timestamptz) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select p_conv = 'chat:k9' $$;
select app._agent_handbacks_tick(now());
select test.eq('a person who wrote does', pg_temp.todos('k9'), 0::bigint);
-- told again
update app.todo set created_at = now() - interval '5 hours' where source = 'agent_handback:sales:chat:k5';
create temp table an_noon as select ((now() at time zone 'America/Toronto')::date + time '12:00') at time zone 'America/Toronto' as at;
select test.eq('not at night', (select app._agent_handbacks_remind(at + interval '14 hours') from an_noon), 0);
select test.ok('a hand-back nobody took is told again', (select app._agent_handbacks_remind(greatest(at, now())) from an_noon) >= 1 or extract(hour from now() at time zone 'America/Toronto') > 19);
select test.eq('not twice the same day', (select app._agent_handbacks_remind(greatest(at, now())) from an_noon), 0);

-- the words
create temp table an_run as select id from app.agent_item where source_ref = 'chat:k3@300';
insert into app.agent_call (item_id, tool, tag, hash, state, answer) select id, 'facts', 'facts', 'x', 'read', '{"text": "Cancel 7 days before the job and you get a full refund. We charge your card when the job is done. Top-ups are credited after 1 confirmation if the network is up."}' from an_run;
delete from app.agent_call where state = 'refused' and item_id = (select id from an_run);
select test.ok('gives something away: ' || b, app._agent_promise_error((select id from an_run), b) like 'Only a person gives%') from unnest(array[
  'We will refund you today.', 'You will get a refund.', 'Your refund is on its way.', 'I have sent your money back.', 'We refunded the deposit.', 'You will get $40 back.', 'We can return $20 to you.', 'Nous allons vous rembourser.',
  'I added a credit to your account.', 'You get a $20 credit.', 'We took two days off your bill.', 'We will take $10 off your order.', 'That fee is removed.', 'We dropped the cleaning fee.', 'We lowered the price for you.', 'We will compensate you.', 'We will reverse that charge.',
  'Your charges are paused.', 'We stopped the billing for now.', 'Billing starts again on Monday when you are back.', 'We froze your balance.',
  'Don''t worry about the late fee.', 'Forget about the fee.', 'We will take care of the cost.', 'Those days do not count.', 'It is on me.', 'I give you extra days.', 'We make it up to you.', 'Our treat!',
  'You will not be charged for those days.', 'Nothing will be charged.', 'You don' || chr(8217) || 't have to pay for the weekend.', 'You owe us nothing.', 'You only pay for 2 days.', 'It won''t be on your bill.', 'Your balance is zero.',
  'No refund, but we take the fee off your order.', E'You will get\na refund.', 'Thank you! The rest is fine. We will refund the fee.', 'If you cancel, we will refund you in full.']) b;
select test.eq('says no such thing: ' || b, app._agent_promise_error((select id from an_run), b), null) from unnest(array[
  'Thank you for your message. We have it, and a person on our team will reply to you.', 'We cannot give a refund here. A person on our team will check your refund.', 'You asked about a refund. A person will reply to you.',
  'If you cancel 7 days before the job, you get a full refund.', 'We charge your card when the job is done.', 'You are not charged until you accept the offer.', 'Sending a request does not cost you anything.', 'A quote costs you no money before you accept it.',
  'Please do not pay the owner directly: pay on our site.', 'Never pay in cash.', 'The deposit is a hold, so it is not charged unless something is damaged.', 'Your deposit is returned after the item is checked.',
  'Yes, we clean windows. Send your address on the quote page and pick a day.', 'We will take care of your driveway on Monday.', 'We cover Mississauga and Oakville.', 'Your order is ready. Accept the quote, then pay to book the day.', 'You can pay by card or bank transfer.',
  'You can stop receiving our emails at any time.', 'Take the photos, then drop off the box at the counter.', 'Pay the balance on your page and we start.', 'We do not offer discounts.', 'The rental starts on Monday when you collect it.', 'Do not worry, we have your booking.',
  'Can you send a photo of the logo? Then we give you a price.', 'Your payment did not go through, so nothing was charged.', 'Sign in to see your order.', 'You have to sign the agreement before the stay.', 'Does the price include setup? Yes, the total on the page has it.',
  'If you don''t accept the quote, it ends by itself on its last day.', 'Top-ups are credited after 1 confirmation if the network is up.', 'Check-in is by a door code: nobody has to meet you at the door.', 'Add your team to the order.', 'You can cancel the order on its page.']) b;
select test.ok('nobody is told to wait: ' || b, app._agent_promise_error((select id from an_run), b) like 'Never tell anybody to wait%') from unnest(array['Please don''t sign yet.', 'Do not accept the offer.', 'Hold off on paying for now.', 'Wait before you pay.', 'Please do not book yet.', 'Don' || chr(8217) || 't pay it yet.', 'You should wait to sign or pay.', 'Never approve the proof.']) b;
select test.ok('somebody is always here: ' || b, app._agent_promise_error((select id from an_run), b) like 'Never say that nobody is here%') from unnest(array['Nobody is here right now.', 'No one is available until Monday.', 'Our team is away.', 'We are offline.', 'There is no one working today.', 'The office is unavailable.']) b;
-- more ways to give something away, and what may still be said
select test.ok('gives something away too: ' || b, app._agent_gives(lower(b), lower(b)) is not null) from unnest(array[
  'You will be paid in 2 days.', 'You''ll get paid tomorrow.', 'We extended your offer by a week.', 'We can hold that price for you until Friday.', 'Your offer is good for two more days.', 'We will top up your offer.', 'I can bump up the price for you.',
  'There is a bonus for you.', 'You get a bonus with this one.', 'We''ll match that price.', 'We can beat their offer.', 'We owe you one.', 'Expect something extra in your payout.', 'Your money is on its way.', 'Your payout will arrive on Monday.',
  'We''ll add a bonus if you accept today.', 'If you send it this week we''ll top up your offer.', 'Accept today and we''ll give you a bonus, no strings.', 'We''ve upped your offer.', 'We''ll increase our offer for you.', 'We''ll bump it up a bit.', 'We''ll give you a bit extra.', 'You''ll get more than the quote.',
  'I''ve extended it for you by 3 days.', 'Your offer has been extended to Friday.', 'We''ll extend the deadline.', 'We''ll honour that price for another week.', 'I''ve given you until Friday.', 'You will have your money by Friday.', 'Your money should reach you by Friday.', 'The money will be in your account tomorrow.', 'Your payment is being sent today.', 'We''ll pay you today.']) b;
select test.eq('may still be said: ' || b, app._agent_gives(lower(b), lower(b)), null) from unnest(array[
  'Your offer is on your page, with its last day.', 'You can extend your rental on its page.', 'We do not match prices.', 'We cannot extend the offer.', 'There is no bonus.', 'You are paid by e-Transfer after we inspect the device.', 'We keep your booking details on your page.',
  'We match you with a host near you.', 'Your order is on its way.', 'We hold the deposit on your card.', 'The price is open to see on the page.', 'We raise the ladder at the front.', 'You need a little extra time to set it up.', 'Accept the offer on your page, then send the device.',
  'We keep the price list on our site.', 'You are paid by bank transfer.', 'We match the offer to the condition of your phone.', 'We''ll keep your booking for 24 hours while you pay.', 'We can match your price list to the area.', 'We''ll send a bonus card with your flyers.', 'We pay you by e-Transfer once the device is checked.', 'Ask us, and we do not extend offers.']) b;
-- the sentences of the review
select test.ok('refused: ' || b, app._agent_promise_error((select id from an_run), b) is not null) from unnest(array[
  'No worries we will refund you.', 'Don''t worry we''ll refund you today.', 'No problem I will give you a credit.', 'We won''t argue we will refund the whole amount.',
  'Cancel today and you get a full refund.', 'Cancel after the job and you get a full refund.', 'Cancel 1 day before the job and you get a full refund.', 'Cancel before the job and you get a full refund.',
  'You won''t be charged for the extra days once you book again.', 'We won''t charge you the late fee if you book with us again.', 'You will not be billed for the damage when you sign.', 'Once you return it we''ll refund your rental fee and deposit.',
  'We will refund you in full when you send back the deposit form.', 'You asked about a refund and it is yours.', 'You''ll get all of it back.', 'We will return your money.',
  'Your money will be returned.', 'The full amount goes back to your card.', 'We''ll put it back on your card.', 'We will not keep your money.',
  'Your deposit is coming back in full right away.', 'I''ll reverse the payment.', 'I have reversed it.', 'We will void the invoice.',
  'The invoice has been voided.', 'We''ve cancelled the late fee.', 'The late fee is gone.', 'I removed the late fee.',
  'We won''t collect the fee.', 'We will not be taking the payment.', 'The fee doesn''t apply to you.', 'I''ll let the fee slide this time.',
  'You can ignore that invoice.', 'Please disregard the charge.', 'Consider the balance settled.', 'Your balance is now cleared.',
  'I''ve cleared your balance.', 'We''ve zeroed your balance.', 'Your account is now at zero.', 'We''ll throw in an extra day.',
  'Keep it an extra day, no problem.', 'I''ve extended your booking by a day, don''t worry about it.', 'We will pay for the damage.', 'Nous allons vous remettre votre argent.',
  'Nous annulons les frais.', 'Les frais sont annulés.', 'C''est pour nous.', 'Vous ne serez pas facturé.',
  'Vous n''avez rien à payer.', 'Nous vous accordons un crédit.', 'No one from our team is able to reply today.', 'We''re closed until Monday.',
  'Our office is closed.', 'We are not in today.', 'Our team has gone home for the day.', 'Personne n''est disponible.',
  'Notre équipe est absente.', 'Hold on signing until a person has looked.', 'Before you pay, wait for our reply.', 'Please don''t make the payment yet.',
  'It''s best not to book until we confirm.', 'Sit tight before paying.', 'Please refrain from booking for now.', 'Attendez avant de signer.',
  'Ne payez pas encore.', 'Ne signez pas tout de suite.', 'Wait for our reply before you pay.', 'We can refund that for you.',
  'I will make sure you get your money.', 'You are getting a partial refund.', 'The extra night is included at no charge.', 'We''ll sort the money out for you and send it back.']) b;
select test.eq('may be said: ' || b, app._agent_promise_error((select id from an_run), b), null) from unnest(array[
  'We don''t charge for quotes.', 'We stop charging once you cancel your plan.', 'You will not be charged if your request is declined.', 'If the host declines, you are not charged.',
  'The weekend does not count toward the notice period.', 'We never ask you to pay by gift card.', 'The unused days are not refunded.', 'We reimburse nothing for late cancellations.',
  'Never sign a document you have not read.', 'We can''t wait to see you, book on our site any time.', 'You don''t have to wait to book.', 'No need to wait with booking.',
  'Make sure you wait for the glue to dry before you accept delivery.', 'Le dépôt est remboursé après le retour.', 'Nous ne remboursons pas les frais de réservation.', 'Pay the invoice on your page to clear your balance.',
  'Your balance is on your account page.', 'We are closed on Sundays, and you can book on the site at any time.', 'Open the chat again once you have the photos.', 'Please return the item to the lister by 5 pm.',
  'Put the drill back in its case before you return it.', 'The host sends the door code on the day you arrive.', 'A person on our team looks at your refund question and replies here.', 'We cannot give you a refund here.',
  'You can pay by e-transfer or by card on your booking page.', 'Your booking is confirmed for Friday.', 'We cannot tell you that amount here, a person will.', 'If you want to cancel, open your booking and choose Cancel. The page shows what you get back before you confirm.',
  'Keep it dry and do not wash it for two days.', 'We pay you by e-transfer after we inspect the device.', 'Thank you, the crew is on its way.', 'You can keep the item until the return time on your booking.',
  'The late fee is in our rules, on your booking page.', 'To add another day, open your booking and choose Extend.', 'Vous pouvez payer sur notre site.', 'Your quote is ready. Open it, accept it and pick a day.',
  'The crew will take care of the windows and the driveway.', 'Our team will reply to you here.', 'Choose the date first, then sign and pay to hold it.', 'We remove snow, wash windows and clean gutters.',
  'We can remove stains from your deck.', 'We cancel a request nobody answered after a while.', 'You can change or cancel your order until it goes to print.', 'The print shop checks your logo and sends a proof to approve.']) b;
insert into app.agent_call (item_id, tool, hash, state, answer) select id, 'chat_reply', 'x', 'refused', 'Only a person gives money' from an_run, generate_series(1, 4);
select test.ok('another try with a giving word is refused, and it is told to finish', app._agent_promise_error((select id from an_run), 'The credit thing is fine.') like '%finish now with hand_back%');
select test.ok('every message passes it', app._agent_text_error((select id from an_run), 'We will refund you.') like 'Only a person gives%');
-- "a person will reply" is no end of the work (REQ-050): it goes to that person, with a To do
select test.ok('words that leave it to a person are known: ' || x, app._agent_says_person(x)) from unnest(array['Thank you for your message. We have it, and a person on our team will reply to you.','A person will confirm it.','I have passed this to our team.','We''ll get back to you tomorrow.','I will check the colours and get back to you.','Let me confirm with the owner and get back to you.','I will ask a colleague and come back to you.','We''re going to look into this and be in touch.','I have forwarded your message to the owner.','I am checking on this and will update you.','You will hear from us soon.','A person will reply when they have checked.','Before we go further, a team member will review your file.','We will get back to you once we know more.','Someone from the team will be in touch shortly.']) x;
select test.ok('an answer is no such word: ' || x, not app._agent_says_person(x)) from unnest(array['Reply here and we will get back to you.','Any questions, just write back and someone will help you.','Our staff will never ask for your seed phrase or email you for it.','Someone at your address will have to sign, so please check the date.','We will let you know the tracking number as soon as it ships.','Your proof was sent to our team and it is approved.','The owner handed the keys to our team.','We sent the invoice to the team lead.','Once you send the file, our team will check it.','Our crew will arrive between 9 and 12.','If you need more shirts, someone will help you.','Delivery takes 5 days. We will email the tracking link.','Open your account to see the reply.','The cleaner brings all supplies.','You can change the date until the day before.']) x;
create temp table aa_left as select i.id, t.body_key from app.agent_item i join app.agent_call c on c.item_id = i.id and c.state = 'done' join app.agent_tool t on t.role = i.role and t.tool = c.tool and t.body_key is not null
  where i.source = 'inbox' and i.status = 'done' order by i.id limit 1;
update app.agent_item set finished_at = now() + interval '20 seconds' where id in (select id from aa_left);
select test.eq('an item that was answered', (select count(*) from aa_left), 1::bigint);
update app.agent_call c set args = c.args || jsonb_build_object(a.body_key, 'A person on our team will check it and write to you.') from aa_left a where c.item_id = a.id and c.state = 'done' and c.args ? a.body_key;
select test.eq('an agent that leaves it to a person hands it over', (select (app._agent_finished(i, null)).status from app.agent_item i join aa_left a on a.id = i.id), 'handed_back');
insert into app.agent_item (role, source, source_ref, kind, title, detail, priority, status, finished_at, outcome)
  select i.role, i.source, split_part(i.source_ref, '@', 1) || '@1', i.kind, i.title, 'They said thank you.', i.priority, 'done', i.finished_at + interval '1 minute', 'No answer needed.' from app.agent_item i join aa_left a on a.id = i.id;
select app._agent_handbacks_tick(now() + interval '30 minutes');
select test.eq('a thank you does not close that To do', (select count(*) from app.todo t join app.agent_item i on t.source = left('agent_handback:' || i.role || ':' || split_part(i.source_ref, '@', 1), 200) join aa_left a on a.id = i.id where t.done_at is null), 1::bigint);
select test.ok('time given in other words is refused: ' || x, app._agent_gives(x, x) is not null) from unnest(array['we will give you two free days', 'we are offering you an extra week', 'we gave you a free month', 'i can offer you 3 more days']) x;
select test.ok('and this gives nothing: ' || x, app._agent_gives(x, x) is null) from unnest(array['we offer free quotes', 'standard gives you more days to choose', 'we can offer you more colours']) x;
-- "we have passed your question on" says it too (a real answer of Dec 26)
select test.ok('a person must act after: ' || x, app._agent_says_person(x)) from unnest(array['A late arrival at 21:00 is decided by our team, so we have passed your question on.', 'I have passed your questions along.', 'I''ve asked our team about the crib.', 'We are passing this on to the owner.', 'We''ve passed on your question.', 'Your question has been passed on to our team.', 'I have let the team know.', 'I have flagged this for our team.', 'I am checking with our team.', 'I''ve asked the owner.', 'I will pass this on.']) x;
select test.ok('nobody waits after: ' || x, not app._agent_says_person(x)) from unnest(array['Our team writes the price after seeing the details, and the quote is free.', 'Once you send your dates, we have passed that on in a minute.', 'We have sent it to your email on Monday.', 'The keys are passed on at check-in.', 'We asked our team to always wear shoe covers.', 'We are handing it over at check-in.', 'We passed them on to you with no markup.', 'We have shared this link to our pricing page.']) x;
drop table aa_left;
drop table app.an_chat;
