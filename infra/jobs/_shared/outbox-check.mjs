// Read only: every outbox table, its rows by status and age, so a flood of old mail is seen before the tick is switched on.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const t = await sql`select table_schema||'.'||table_name as t from information_schema.tables where table_name ~ '(outbox|email_queue|sms_queue|text_queue|push_queue)' and table_schema in ('app','public','pb') order by 1`;
  console.log('tables', JSON.stringify(t.map((x) => x.t)));
  for (const { t: name } of t) {
    try {
      const cols = (await sql`select column_name from information_schema.columns where table_schema||'.'||table_name = ${name}`).map((c) => c.column_name);
      const st = cols.includes('status') ? 'status' : cols.includes('sent_at') ? "(case when sent_at is null then 'unsent' else 'sent' end)" : "'all'";
      const at = cols.includes('created_at') ? 'created_at' : cols.includes('at') ? 'at' : 'now()';
      const rows = await sql.unsafe(`select ${st}::text as status, count(*)::int as n, min(${at}) as oldest, max(${at}) as newest from ${name} group by 1 order by 1`);
      console.log(name, JSON.stringify(rows));
    } catch (e) { console.log(name, 'ERROR', String(e.message).slice(0, 160)); }
  }
} catch (e) { console.log('ERROR', String(e.message).slice(0, 200)); }
await sql.end();
