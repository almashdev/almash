-- 0024 (REQ-068) A visitor waiting in live chat reaches the hub. The chat's own alert (0023) goes to this site's staff
-- only; the hub reads app.site_alert (internal_api changes), so the waiting count is mirrored there: one urgent alert
-- "chat_waiting" while any chat waits for a person, cleared when none does. A statement trigger keeps it true for every
-- way a chat changes (hand-over, a person takes it, closes it, the auto-close job).
create function app.chat_sync_alert() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  select count(*) into n from app.chat_conversation where status = 'waiting';
  perform app.site_alert_set('chat_waiting', n > 0, 'urgent', 'A visitor is waiting in live chat',
    n || (case when n = 1 then ' chat is' else ' chats are' end) || ' waiting for a person', '/staff/chat');
  return null;
end $$;
revoke all on function app.chat_sync_alert() from public, anon, authenticated;
create trigger chat_conversation_alert after insert or update of status on app.chat_conversation for each statement execute function app.chat_sync_alert();

update app.schema_marker set version = 24, applied_at = now();
