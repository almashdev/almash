// Read only: is the notes table there, how many posts, and when did each tick job last run (app.job_run). Prints, changes nothing.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const one = async (label, q) => { try { console.log(label, JSON.stringify(await q())); } catch (e) { console.log(label, 'ERROR', String(e.message).slice(0, 200)); } };
await one('schema_marker', () => sql`select version from app.schema_marker`);
await one('note_post_exists', () => sql`select to_regclass('app.note_post') as t`);
await one('note_post_count', () => sql`select status, count(*)::int as n from app.note_post group by status`);
await one('notes_job_runs', () => sql`select name, at, ms, ok, left(error, 200) as error from app.job_run where name ilike '%note%' order by at desc limit 5`);
await one('recent_jobs_last_15min', () => sql`select name, count(*)::int as runs, max(at) as last from app.job_run where at > now() - interval '15 minutes' group by name order by name`);
await one('latest_run_any_job', () => sql`select max(at) as last, now() as now from app.job_run`);
await sql.end();
