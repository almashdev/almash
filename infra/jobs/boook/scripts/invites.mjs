// The invitations to local businesses (REQ-119), from the server's own shell. Prints counts only, never an address or a name.
//   check  how many were invited and sent, how many wait, bounced, complained or unsubscribed, and how many may be written to and why the others are held (Boook 0205)
//   hold   no new invitation, and those in the queue wait
//   go     on again; the site itself leaves out an address that said no
// Usage: node invites.mjs <check|hold|go>
import postgres from 'postgres';
const mode = process.argv[2];
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const HELD = '2099-01-01T00:00:00Z';
try {
  if (!['check', 'hold', 'go'].includes(mode)) throw new Error('unknown mode');
  if (mode === 'hold') await sql.begin(async (t) => {
    await t`update app.setting set value = 'false' where key = 'supply_invites_on'`;
    await t`update app.notification_outbox set send_after = ${HELD} where template = 'supply_invite' and status = 'queued'`;
  });
  if (mode === 'go') await sql.begin(async (t) => {
    await t`update app.setting set value = 'true' where key = 'supply_invites_on'`;
    await t`update app.notification_outbox set send_after = now() where template = 'supply_invite' and status = 'queued' and send_after = ${HELD}`;
  });
  const [r] = await sql`select (select value from app.setting where key = 'supply_invites_on') as on, count(*)::int as invited,
      count(*) filter (where s.reason = 'bounce')::int as bounced, count(*) filter (where s.reason = 'complaint')::int as complained,
      count(*) filter (where s.reason = 'unsubscribe')::int as unsubscribed
    from app.supply_business b left join app.email_suppression s on s.address = b.contact_email where b.invited_at is not null`;
  // what the emails themselves carry: our mailing address in both forms, and an unsubscribe link
  const mail = await sql`select case when o.status = 'queued' and o.send_after = ${HELD} then 'held' else o.status end as state, count(*)::int as n,
      count(*) filter (where position(a.v in o.html) > 0 and position(a.v in o.body_text) > 0)::int as with_mailing_address,
      count(*) filter (where o.unsubscribe_url is not null and position(o.unsubscribe_url in o.body_text) > 0)::int as with_unsubscribe,
      min(o.sent_at) as first_sent, max(o.sent_at) as last_sent
    from app.notification_outbox o, (select value #>> '{}' as v from app.setting where key = 'supply_mail_address') a
    where o.template = 'supply_invite' group by 1 order by 1`;
  const [w] = await sql`select app.supply_invite_counts() as may`;
  console.log(JSON.stringify({ ...r, mail, may: w.may }));
} catch (e) { console.log('failed:', e.code ?? e.message); process.exitCode = 1; }
await sql.end();
