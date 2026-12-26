-- Closes what our own team left behind after trying a live site: chats, leads and their open To dos. Only words a customer cannot
-- write by chance count ("test by our own team"), or the exact questions of the tries of Dec 26, inside the minutes they were sent.
-- One transaction: when closing would send anyone an email, nothing is changed. For a public log: it prints counts only.
\set ON_ERROR_STOP 1
begin;
do $$
declare
  conv boolean := to_regclass('app.chat_conversation') is not null;
  mark text := '%test by our own team%';
  asked text[] := array['how do deposits work?', 'can i rent a drill for two days?', 'if the thing i rented breaks while i have it, who takes care of that?',
    'am i able to reach the renter by phone before a booking?', 'how much are 24 embroidered hats?', 'is there a smallest number of shirts i have to take?',
    'what happens with my hoodies when the picture comes out crooked?', 'do you clean gutters in oakville?',
    'will i have to stay home while your people wash the windows?', 'could my card number be stolen on your site?'];
  mails bigint; chats uuid[]; leads uuid[]; n_chats int; n_leads int; n_todos int;
begin
  select count(*) into mails from app.notification_outbox;
  if conv then
    select array_agg(c.id) into chats from app.chat_conversation c where exists (select 1 from app.chat_message m where m.conversation_id = c.id and m.sender = 'visitor' and (m.body ilike mark
      or lower(btrim(m.body)) = any(asked) and c.email is null and c.phone is null and m.at between '2026-12-26 21:15+00' and '2026-12-26 21:40+00'));
    update app.chat_conversation set status = 'closed', closed_at = now(), closed_reason = 'staff' where id = any(chats) and (status <> 'closed' or closed_reason is distinct from 'staff');
  else
    select array_agg(c.id) into chats from app.chat_thread c where c.name = 'Almash team test' or exists (select 1 from app.chat_message m where m.thread_id = c.id and m.author = 'guest' and m.body ilike mark);
    update app.chat_thread set status = 'closed', closed_at = now() where id = any(chats) and status <> 'closed';
  end if;
  get diagnostics n_chats = row_count;
  select array_agg(l.id) into leads from app.lead l where l.message ilike mark;
  update app.lead set status = 'lost' where id = any(leads) and status in ('new', 'contacted', 'qualified', 'quoted');
  get diagnostics n_leads = row_count;
  update app.todo t set done_at = now() where t.done_at is null and exists (select 1 from unnest(coalesce(chats, '{}') || coalesce(leads, '{}')) as x(id) where position(x.id::text in concat_ws(' ', t.source, t.url, to_jsonb(t) ->> 'lead_id')) > 0);
  get diagnostics n_todos = row_count;
  if (select count(*) from app.notification_outbox) <> mails then raise exception 'closing our own tests would send an email: nothing was changed'; end if;
  raise notice 'our own tests closed: % chats, % leads, % To dos', n_chats, n_leads, n_todos;
end $$;
commit;
