-- 0022 email through Amazon SES only (REQ-062, owner Dec 5 2026). Kit 0.3.0: marketing may be recorded as sent by SES.
-- 'resend' stays a legal provider value for rows sent before this migration.
alter table app.notification_outbox drop constraint if exists notification_outbox_marketing_not_ses;
update app.schema_marker set version = 22, applied_at = now();
