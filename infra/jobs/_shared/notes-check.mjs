// Read only: the notes table, when each tick job last ran (app.job_run), and the week in review: errors people met and who still waits. Prints, changes nothing.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const one = async (label, q) => { try { console.log(label, JSON.stringify(await q())); } catch (e) { console.log(label, 'ERROR', String(e.message).slice(0, 200)); } };
await one('schema_marker', () => sql`select version from app.schema_marker`);
await one('note_post_exists', () => sql`select to_regclass('app.note_post') as t`);
await one('note_post_count', () => sql`select status, count(*)::int as n from app.note_post group by status`);
// the job log differs by brand: app.job_run with rows (name, at), app.job_run with one row per job (last_ok_at), zil.job_runs
const variants = [
  ['app.job_run rows', () => sql`select name, count(*)::int as runs, max(at) as last, bool_and(ok) as all_ok from app.job_run where at > now() - interval '15 minutes' group by name order by name`],
  ['app.job_run per job', () => sql`select name, last_ok_at, last_fail_at, fails, left(last_error, 160) as error from app.job_run order by name`],
  ['zil.job_runs rows', () => sql`select name, count(*)::int as runs, max(at) as last, bool_and(ok) as all_ok from zil.job_runs where at > now() - interval '15 minutes' group by name order by name`],
];
let shown = false;
for (const [label, q] of variants) { try { console.log('job_log', label, JSON.stringify(await q())); shown = true; break; } catch { /* next variant */ } }
if (!shown) {
  console.log('job_log none of the known tables exists');
  await one('job_tables', () => sql`select table_schema||'.'||table_name as t from information_schema.tables where table_schema in ('app','public','bb','tr','boo') and table_name ~ '(job|tick|cron|run)' order by 1`);
}
await one('job_run_columns', () => sql`select column_name from information_schema.columns where table_schema='app' and table_name='job_run' order by ordinal_position`);
await one('job_run_all', () => sql`select * from app.job_run limit 40`);
await one('zil_failures', () => sql`select name, left(error, 160) as error, at from zil.job_runs where not ok order by at desc limit 5`);
// REQ-024 (almash.ca): when the open roles were last read from the hub, and how many are shown
await one('careers_sync', () => sql`select last_ok_at, last_try_at, last_error, (select count(*)::int from app.careers_role where status = 'open') as open_roles from app.careers_sync`);
// REQ-112: did Lens keep any page opened by a private link before the skip list had it? Counts only: no address, content or person.
await one('lens_on', () => sql`select enabled from app.lens_setting`);
await one('lens_private_pages', () => sql`select split_part(v.path, '/', 2) as page, count(*)::int as views, count(r.view_id)::int as copies, count(distinct v.session_id)::int as visits
  from app.lens_view v left join app.lens_recording r on r.view_id = v.id
  where v.path ~ '^/(answer|ask|q|po|review|notifications)/' group by 1 order by 1`);
// REQ-112: how many stored page addresses still hold a private link's key (a uuid or a long hex part), per table. Counts only.
await one('stored_link_keys', async () => {
  const cols = await sql`select c.table_schema as s, c.table_name as t, c.column_name as c from information_schema.columns c join information_schema.tables b using (table_schema, table_name)
    where b.table_type = 'BASE TABLE' and c.data_type = 'text' and c.table_schema not in ('pg_catalog', 'information_schema', 'auth', 'storage')
      and c.column_name in ('path', 'page', 'landing', 'last_path', 'first_path', 'referrer', 'ref', 'page_path')`;
  const out = [];
  for (const { s, t, c } of cols) {
    const [r] = await sql`select count(*)::int as n from ${sql(s)}.${sql(t)} where ${sql(c)} ~ '^(https?://[^/]+)?/' and ${sql(c)} !~ '^(https?://[^/]+)?/(account|staff|admin|internal)' and ${sql(c)} ~* '/([0-9a-f]{24,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-)'`;
    if (r.n) out.push({ table: `${s}.${t}`, column: c, rows: r.n });
  }
  return out;
});
// REQ-105 (Ajar): did the business import reach the open map? Counts and outcomes only: no business name, address, phone or email.
await one('sourcing_regions', () => sql`select r.place_id, r.last_run_at, r.last_outcome, r.businesses from app.source_region r where r.last_run_at is not null order by r.last_run_at desc limit 25`);
await one('sourcing_listed', () => sql`select source, listed, count(*)::int as n from app.source_business group by 1, 2 order by 1, 2`);
await one('sourcing_counts', () => sql`select (select count(*) from app.source_business)::int as businesses, (select count(*) from app.source_item)::int as items,
  (select count(*) from app.source_business b join app.account a on a.id = b.account_id where b.claimed_at is null and not app.is_placeholder_email(a.email))::int as unclaimed_with_own_address,
  (select count(*) from app.source_claim_mail where status <> 'held')::int as claim_mails_not_held,
  (select count(*) from app.notification_outbox where app.is_placeholder_email(lower(to_address)) and status <> 'suppressed')::int as mail_to_unclaimed`);
// REQ-112: do the To do rules hold on the live list? Counts only: no title, person or address. `people_twice` and `admin_no_reason` should be 0.
await one('todo_rules', () => sql`with t as (select x.*, app.todo_rule_of(to_jsonb(x)) k from app.todo x where x.done_at is null and (x.snoozed_until is null or x.snoozed_until <= now()))
  select (select count(*) from app.todo_rule)::int as rules, count(*)::int as open, count(*) filter (where role = 'admin')::int as admin,
    count(*) filter (where role = 'admin' and (k).admin_only is null)::int as admin_no_reason, count(*) filter (where merged <> '[]')::int as joined,
    (select count(*) from (select 1 from t a where a.who is not null group by a.who, a.role having count(*) > 1) d)::int as people_twice from t`);
await one('todo_admin_no_reason_kinds', () => sql`select split_part(coalesce(source, kind), ':', 1) as kind, count(*)::int as n from app.todo x
  where done_at is null and role = 'admin' and (app.todo_rule_of(to_jsonb(x))).admin_only is null group by 1 order by 2 desc limit 20`);
// REQ-001: the week in review. Which errors did people meet in 7 days, and who still waits for an answer? Counts and kinds only: words in
// quotes, addresses and numbers are taken out of a message, and of a page address only its first two parts are kept.
const CLEAN = (c) => sql`left(regexp_replace(regexp_replace(regexp_replace(${sql(c)}, '"[^"]*"|''[^'']*''|\\([^)]*\\)', '..', 'g'), '\\S+@\\S+|https?://\\S+|\\+?\\d[\\d -]{6,}', '..', 'g'), '\\d+', '#', 'g'), 110)`;
await one('week_site_errors', () => sql`select kind, '/' || split_part(path, '/', 2) || '/' || regexp_replace(split_part(split_part(path, '?', 1), '/', 3), '^.*[0-9A-F].*$|^.{24,}$', '..') as page, ${CLEAN('message')} as message,
  count(*)::int as n, max(at) as last from app.site_error where at > now() - interval '7 days' group by 1, 2, 3 order by n desc limit 40`);
await one('week_mail_refused', () => sql`select status, ${CLEAN('last_error')} as error, count(*)::int as n, max(created_at) as last from app.notification_outbox where created_at > now() - interval '7 days' and last_error is not null group by 1, 2 order by n desc limit 20`);
await one('waiting_chats', () => sql`select t.status, count(*)::int as n, min(t.last_at) as oldest from app.chat_thread t
  where (select m.author from app.chat_message m where m.thread_id = t.id order by m.id desc limit 1) = 'guest' group by 1`);
await one('waiting_chats_kit', () => sql`select c.status, count(*)::int as n, min(c.created_at) as oldest from app.chat_conversation c
  where c.status = 'waiting' or (c.status <> 'closed' and (select m.sender from app.chat_message m where m.conversation_id = c.id order by m.id desc limit 1) = 'visitor') group by 1`);
// REQ-141 (Ajar's shape of the kit chat): each open To do about a chat, with the state of that chat. Yes, no, counts and codes only: no word, name, contact or link.
await one('chat_todos', () => sql`select to_char(t.created_at, 'MM-DD HH24:MI') as todo, t.kind, t.role, c.number::int as chat, c.status, c.closed_reason, to_char(c.created_at, 'MM-DD HH24:MI') as began, to_char(c.last_visitor_at, 'MM-DD HH24:MI') as last_words,
    m.visitor, m.ai, m.staff, m.last, m.chars, m.ours, (c.email is not null or c.phone is not null) as contact, coalesce(c.email ~* '@(almash[.]ca|ajar[.]rent|example[.](com|test|org))$', false) as our_contact, c.human_requested_at is not null as wants_person,
    (select jsonb_agg(jsonb_build_object('status', i.status, 'tries', i.attempts, 'at', to_char(i.created_at, 'MM-DD HH24:MI'), 'calls', (select string_agg(k.tool || ' ' || k.state, ', ' order by k.id) from app.agent_call k where k.item_id = i.id)) order by i.created_at) from app.agent_item i where i.source_ref like 'chat:' || c.id || '%') as agent
  from app.todo t join app.chat_conversation c on c.id::text = substring(t.url from 'c=([0-9a-f-]{36})')
  cross join lateral (select count(*) filter (where sender = 'visitor')::int as visitor, count(*) filter (where sender = 'ai')::int as ai, count(*) filter (where sender = 'staff')::int as staff, sum(length(body)) filter (where sender = 'visitor')::int as chars,
      (array_agg(sender order by id desc) filter (where sender <> 'system'))[1] as last, coalesce(bool_or(body ~* 'our own (team|test)|test by (our|the)|this is (just )?a test|please ignore|e2e|example[.]test') filter (where sender = 'visitor'), false) as ours from app.chat_message where conversation_id = c.id) m
  where t.done_at is null order by t.created_at`);
// who is told about a customer: staff rows and the staff emails of 30 days. Counts and template names only.
await one('staff_active', () => sql`select role, count(*)::int as n from app.staff where active group by 1 order by 1`);
await one('staff_mail_30_days', () => sql`select template, status, count(*)::int as n, count(distinct lower(to_address))::int as people, max(created_at) as last from app.notification_outbox
  where created_at > now() - interval '30 days' and to_address in (select email from app.staff) group by 1, 2 order by 3 desc limit 25`);
await one('waiting_replies', () => sql`select channel, count(*)::int as n, min(received_at) as oldest from app.reply_event where replied_at is null group by 1`);
// one waiting chat, step by step: who wrote when, how long, which subject words it has, and what the agent did. Never the words, a name or an address.
await one('waiting_chat_steps', () => sql`select e.received_at, e.replied_at, e.replied_by, t.status, t.closed_at, t.booking_id is not null as about_a_stay, t.customer_id is not null as signed_in, nullif(t.email, '') is not null as left_email, t.email ~* '(example[.]test|@almash[.]ca|@boook[.]ca)$' as our_address,
    '/' || split_part(coalesce(t.page, ''), '/', 2) as page, e.again_at, e.held_at,
    (select jsonb_agg(jsonb_build_object('by', m.author, 'agent', app.is_agent(m.staff_id), 'at', m.created_at, 'length', length(m.body), 'our_test', m.body ~* 'test by our (own )?team|our own team|this is a test',
       'about', (select jsonb_agg(w) from unnest(array['price|cost|how much', 'boat', 'jet', 'car|vehicle', 'chauffeur|driver', 'condo|house|place|stay', 'refund|cancel', 'person|human|agent', 'list my|host|owner', 'job|hiring']) w where m.author = 'guest' and m.body ~* w)) order by m.id) from app.chat_message m where m.thread_id = t.id) as messages,
    (select jsonb_agg(jsonb_build_object('status', i.status, 'role', i.role, 'attempts', i.attempts, 'created', i.created_at, 'finished', i.finished_at, 'calls',
       (select jsonb_agg(jsonb_build_object('tool', c.tool, 'state', c.state, 'at', c.at) order by c.id) from app.agent_call c where c.item_id = i.id)) order by i.created_at) from app.agent_item i where i.source_ref like 'chat:' || t.id || '%') as agent
  from app.reply_event e join app.chat_thread t on t.id::text = e.ref where e.channel = 'chat' and (e.replied_at is null or exists (select from app.todo o where o.done_at is null and o.source like '%:chat:' || t.id || '%')) order by e.received_at limit 5`);
await one('waiting_todos', () => sql`select split_part(coalesce(source, kind), ':', 1) || ':' || split_part(coalesce(source, ''), ':', 2) as kind, role, count(*)::int as n, min(created_at) as oldest from app.todo
  where done_at is null and (source ~ 'chat|reply|inbox|message' or kind ~ 'chat|reply|inbox|message') and source !~ '@' group by 1, 2 limit 20`);
await one('waiting_leads', () => sql`select status, count(*)::int as n, min(created_at) as oldest from app.lead where status = 'new' group by 1`);
await one('now', () => sql`select now() as now`);
await one('pdf_job_errors', () => sql`select kind, status, attempts, error from app.pdf_job where error is not null order by run_after desc limit 5`);
await sql.end();
await one('pdf_job_errors', () => sql`select kind, status, attempts, error from app.pdf_job where error is not null order by run_after desc limit 5`);
