// Read only: is the notes table there, how many posts, and when did each tick job last run (app.job_run). Prints, changes nothing.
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
// REQ-112: did Lens keep any page opened by a private link before the skip list had it? Counts only: no address, content or person.
await one('lens_on', () => sql`select enabled from app.lens_setting`);
await one('lens_private_pages', () => sql`select split_part(v.path, '/', 2) as page, count(*)::int as views, count(r.view_id)::int as copies, count(distinct v.session_id)::int as visits
  from app.lens_view v left join app.lens_recording r on r.view_id = v.id
  where v.path ~ '^/(answer|ask|q|po|review|notifications)/' group by 1 order by 1`);
await one('now', () => sql`select now() as now`);
await one('pdf_job_errors', () => sql`select kind, status, attempts, error from app.pdf_job where error is not null order by run_after desc limit 5`);
await sql.end();
await one('pdf_job_errors', () => sql`select kind, status, attempts, error from app.pdf_job where error is not null order by run_after desc limit 5`);
