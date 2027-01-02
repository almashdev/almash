// REQ-024, REQ-038: connects each business to the hub (spec 7.1). The two signing secrets of a business are made here,
// sealed into hub.service_key and handed to the server in a file only root reads: nobody sees or types them, and none is printed.
//   node hub-link.mjs check|link <plan.json> [<answer file>]
// plan: [{slug, name, domain, live, in: <the business's key id for calls from the hub, or "">, out: <its key id for calls to the hub, or "">}]
// check changes nothing. link makes a business row and a key only where the hub does not already hold that id, live.
import { createCipheriv, randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';

/** The hub's sealed layout (hub/src/lib/crypto/enc.ts seal): version 1, 12-byte IV, 16-byte tag, ciphertext. */
export function seal(key, plain, aad) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), body]);
}
const DIRECTIONS = [['in', 'hub_to_biz', (s) => `hub-to-${s}`], ['out', 'biz_to_hub', (s) => `${s}-to-hub`]];

/** Hands out each new key as it is made, so a run that stops half way loses none: <slug> <in|out> <key id> <secret>. */
export async function link(sql, plan, mode, encKey, give = () => undefined) {
  for (const b of plan) {
    const [row] = await sql`select status from hub.business where slug = ${b.slug}`;
    const report = { business: b.slug, row: row?.status ?? 'missing' };
    if (mode === 'link') {
      if (!row) await sql`insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status)
        values (${b.slug}, ${b.name}, ${`http://${b.slug}-web:3000`}, ${`https://${b.domain}`}, ${`https://${b.domain}/sso/callback`}, ${b.live ? 'live' : 'setup'})`;
      else if (b.live && row.status === 'setup') await sql`update hub.business set status = 'live' where slug = ${b.slug}`;
    }
    for (const [side, direction, name] of DIRECTIONS) {
      const [known] = b[side] ? await sql`select 1 from hub.service_key where key_id = ${b[side]} and business = ${b.slug} and direction = ${direction} and retired_at is null` : [];
      report[direction] = known ? 'connected' : 'not connected';
      if (known || mode !== 'link') continue;
      const id = `${name(b.slug)}-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}${randomBytes(3).toString('hex')}`;
      // both sides sign with the text of the secret (kit internal/sign.ts takes a string), so its text is what is sealed
      const secret = randomBytes(32).toString('hex');
      await sql`select app.service_key_add(null, ${b.slug}, ${direction}, ${id}, ${seal(encKey, Buffer.from(secret), `service-key:${id}`)})`;
      give(`${b.slug} ${side} ${id} ${secret}`);
      report[direction] = 'connected now';
    }
    const streams = await sql`select stream, last_ok_at, fail_count, last_error from hub.sync_state where business = ${b.slug} order by stream`;
    report.reads = Object.fromEntries(streams.map((s) => [s.stream, s.fail_count ? `failing (${s.fail_count}), last ok ${s.last_ok_at?.toISOString?.() ?? 'never'}: ${reason(s.last_error)}` : `ok ${s.last_ok_at?.toISOString?.() ?? s.last_ok_at}`]));
    // REQ-132: has it taken the list of numbers on STOP? Its holiday greetings wait for that list. When, and why not: never a number.
    if ((await sql`select to_regclass('hub.text_stop_push') is not null as there`)[0].there) {
      const [p] = await sql`select sent_at, error from hub.text_stop_push where business = ${b.slug}`;
      report.stop_list = !p ? 'not sent' : p.error ? `refused, last taken ${p.sent_at?.toISOString?.() ?? 'never'}: ${reason(p.error)}` : `taken ${p.sent_at?.toISOString?.() ?? 'never'}`;
    }
    // REQ-135: a save could once empty a business's call scripts. How many it has, and each time a save left fewer. Never their words.
    const [c] = await sql`select jsonb_array_length(scripts -> 'situations') s, jsonb_array_length(scripts -> 'faq') f from hub.business_script where business = ${b.slug}`;
    const fewer = await sql`select * from (select id, at, jsonb_array_length(detail #> '{before,scripts,situations}') s0, jsonb_array_length(detail #> '{after,scripts,situations}') s1,
        jsonb_array_length(detail #> '{before,scripts,faq}') f0, jsonb_array_length(detail #> '{after,scripts,faq}') f1
      from hub.audit_log where target_kind = 'business_script' and business = ${b.slug} and action = 'row_update') x where s1 < s0 or f1 < f0 order by id`;
    report.call_scripts = !c ? 'none saved' : `${c.s} situations, ${c.f} questions`;
    if (fewer.length) report.scripts_lost = fewer.map((r) => `${r.at.toISOString()}: situations ${r.s0} to ${r.s1}, questions ${r.f0} to ${r.f1}`);
    console.log(JSON.stringify(report));
  }
}

/** REQ-001: the hub's own work. Names of steps, pages and alerts, counts and times: never a person. */
export async function ownWork(sql) {
  const steps = await sql`select name, fails, (extract(epoch from now() - last_run_at))::int ago, last_ok_at is not null as worked, (extract(epoch from now() - last_ok_at))::int ok_ago from hub.tick_step order by name`;
  console.log(JSON.stringify({ minute_job: steps.map((s) => `${s.name}: ran ${s.ago}s ago, ${s.fails ? `${s.fails} failures in a row, last good ${s.worked ? `${s.ok_ago}s ago` : 'never'}` : 'good'}`) }));
  const pages = await sql`select business, path, result, causes, checked_at from hub.payment_page order by business, path`;
  console.log(JSON.stringify({ payment_pages: pages.map((r) => `${r.business} ${r.path}: ${r.result ?? 'not read yet'}${r.causes.length ? ` (${r.causes.length} causes)` : ''} ${r.checked_at?.toISOString?.() ?? ''}`.trim()) }));
  // REQ-155: how far each open site's pages were told to Bing, and what Bing said when it refused
  if ((await sql`select to_regclass('hub.page_offer') is not null as there`)[0].there) {
    const told = await sql`select business, offered, sent_at, next_at, fails, error, regexp_replace(file, '^https?://[^/]+', '') as file, pos, done_at is not null as done from hub.page_offer order by business`;
    console.log(JSON.stringify({ pages_told_to_bing: told.map((r) => `${r.business}: ${r.offered} told, last ${r.sent_at?.toISOString?.() ?? 'never'}, ${r.done ? 'all told' : `next ${r.file ?? 'the first file'} from ${r.pos}`}${r.fails ? `, ${r.fails} refused in a row: ${r.error}` : ''}`) }));
  }
  const own = await sql`select regexp_replace(ext_id, '[0-9a-f-]{16,}|[0-9]{5,}', '#', 'g') id, business, severity, raised_at from hub.alert where ext_id like 'hub:%' and cleared_at is null order by raised_at desc limit 30`;
  console.log(JSON.stringify({ open_alerts: own.map((r) => `${r.business} ${r.id} ${r.severity} since ${r.raised_at.toISOString()}`) }));
  // REQ-158: bug reports by state, counts only
  console.log(JSON.stringify({ bug_reports: (await sql`select status, count(*)::int as n from hub.bug_report group by status order by status`).map((r) => `${r.status} ${r.n}`) }));
  const jobs = await sql`select job, coalesce(business, 'server') business, max(finished_at) filter (where ok) good, count(*) filter (where not ok and finished_at > now() - interval '3 days')::int bad from hub.job_runs group by 1, 2 order by 1, 2`;
  console.log(JSON.stringify({ server_jobs: jobs.map((r) => `${r.job} ${r.business}: last good ${r.good?.toISOString?.() ?? 'never'}${r.bad ? `, ${r.bad} failed in 3 days` : ''}`) }));
  const [people] = await sql`select count(*) filter (where status = 'active')::int active, count(*) filter (where status = 'active' and totp_confirmed_at is not null)::int two_step from hub.staff`;
  const digest = await sql`select key, coalesce((value ->> 'on')::boolean, false) as is_on from hub.setting where key like 'digest.%' order by key`;
  console.log(JSON.stringify({ staff: people, digests_on: digest.filter((r) => r.is_on).map((r) => r.key) }));
  // which kinds of To do and counts each business sends, for the list of people who wait: kinds, page names and numbers only, never a title
  const todos = await sql`select business, kind, regexp_replace(split_part(url, '/', 4) || '/' || split_part(split_part(url, '/', 5), '?', 1), '[0-9a-f-]{16,}|[0-9]{3,}', '#', 'g') page, count(*)::int n, min(opened_at) oldest from hub.todo where status = 'open' group by 1, 2, 3 order by 1, 4 desc`;
  console.log(JSON.stringify({ open_todos: todos.map((r) => `${r.business} ${/^[a-z0-9_:.-]{1,40}$/.test(r.kind) ? r.kind : 'other'} ${r.page}: ${r.n}, oldest ${r.oldest.toISOString()}`) }));
  const counts = await sql`select business, metric, value::int n from hub.count_now where metric in ('open_leads', 'open_orders', 'unanswered') order by 1, 2`;
  console.log(JSON.stringify({ counts: counts.map((r) => `${r.business} ${r.metric} ${r.n}`) }));
  const waits = await sql`select business, kind, count(*)::int n, min(since) oldest, count(told_at)::int told from hub.waiting where closed_at is null group by 1, 2 order by 1, 2`;
  console.log(JSON.stringify({ people_waiting: waits.map((r) => `${r.business} ${r.kind}: ${r.n}, ${r.told} told, oldest ${r.oldest.toISOString()}`) }));
  const told = await sql`select template, status, count(*)::int n, max(sent_at) last, (array_agg(regexp_replace(error, '[^ ]*@[^ ]*', '[email]', 'g') order by created_at desc))[1] error from hub.email_outbox where template in ('waiting_new', 'waiting_day') and created_at > now() - interval '2 days' group by 1, 2`;
  console.log(JSON.stringify({ waiting_emails: told }));
  // REQ-144: was each source's number read lately, and can a text reach the owner: yes or no and ages, never a count or a number
  const read = await sql`select source, (extract(epoch from now() - live_at))::int live_ago, requests_day = (now() at time zone 'America/Toronto')::date as requests_today from hub.milestone_count order by source`;
  const [phone] = await sql`select coalesce((select nullif(btrim(value #>> '{}'), '') from hub.setting where key = 'milestones.text_to'), (select phone_e164 from hub.staff where is_owner and status = 'active')) ~ '^[+][1-9][0-9]{6,14}$' as on_file, (select count(*)::int from hub.comms_line) as lines`;
  console.log(JSON.stringify({ milestones: read.map((r) => `${r.source}: visitors ${r.live_ago === null ? 'never read' : `read ${r.live_ago}s ago`}, requests ${r.requests_today ? 'read today' : 'not read today'}`), text_number_on_file: phone.on_file === true, shared_line: phone.lines > 0 }));
  const mail = await sql`select status, count(*)::int n from hub.email_outbox where created_at > now() - interval '7 days' or status = 'queued' group by status order by status`;
  console.log(JSON.stringify({ hub_emails_7_days: Object.fromEntries(mail.map((r) => [r.status, r.n])) }));
}

/** Which kind of failure, from a fixed list: the text of an error can hold a person's words, and this log is public. */
const KINDS = ['unknown_key', 'bad_signature', 'unreachable', 'timeout', 'no_key', 'forbidden', 'not_found', 'rate_limited', 'not_supported',
  'invalid input syntax for type integer', 'invalid input syntax for type bigint', 'invalid input syntax for type timestamp', 'invalid input syntax',
  'violates not-null constraint', 'violates check constraint', 'violates foreign key constraint', 'permission denied', 'does not exist', 'must be a JSON'];
export const reason = (e) => { const t = String(e ?? ''); return [/^apply:/.test(t) ? 'the hub could not save it' : '', /^http_\d{3}/.exec(t)?.[0], KINDS.find((k) => t.includes(k))].filter(Boolean).join(': ') || 'another reason'; };

if (process.argv[1]?.endsWith('hub-link.mjs')) {
  const [mode, planFile, answer] = process.argv.slice(2);
  if (!['check', 'link'].includes(mode)) throw new Error('usage: hub-link.mjs check|link <plan.json> [<answer file>]');
  const encKey = Buffer.from((process.env.HUB_KEY_ENC ?? '').trim(), /[-_]/.test(process.env.HUB_KEY_ENC ?? '') ? 'base64url' : 'base64');
  if (mode === 'link' && encKey.length !== 32) throw new Error('HUB_KEY_ENC must be 32 random bytes, base64');
  const sql = (await import('postgres')).default(process.env.DATABASE_URL, { max: 1 });
  try {
    await link(sql, JSON.parse(readFileSync(planFile, 'utf8')), mode, encKey, (l) => appendFileSync(answer, `${l}\n`, { mode: 0o600 }));
    if (mode === 'check') await ownWork(sql);
  } finally { await sql.end(); }
}
