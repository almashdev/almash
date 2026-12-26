// Read only: every outbox table, its rows by status and age, so a flood of old mail is seen before the tick is switched on.
// Then who waits for an answer, and the page errors of the last 7 days. The log is public: counts, dates and the first
// part of a path only, never a word that a person or an error message wrote.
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
  const has = async (name) => (await sql`select to_regclass(${name}) is not null as ok`)[0].ok;
  const show = async (label, needs, query) => {
    for (const n of needs) if (!(await has(n))) return;
    try { console.log(label, JSON.stringify(await sql.unsafe(query))); } catch (e) { console.log(label, 'ERROR', e.code ?? 'unknown'); }
  };
  await show('chats by status and last writer', ['app.chat_conversation', 'app.chat_message'], `
    select c.status, m.sender as last_writer, count(*)::int as n, min(m.at)::date as oldest, max(m.at)::date as newest
    from app.chat_conversation c join lateral (select sender, at from app.chat_message where conversation_id = c.id order by id desc limit 1) m on true group by 1, 2 order by 1, 2`);
  // the shape of a message: its small plain words only. Names, quoted parts, addresses and anything with a digit read as _
  const shape = (m) => String(m).slice(0, 400).replace(/(["'`]).*?\1/g, '_').split(/\s+/).map((w) => (/^[a-z]{1,14}[.,:;]?$/.test(w) ? w : '_')).join(' ').replace(/_( _)+/g, '_').slice(0, 160);
  for (const t of ['app.site_error', 'app.client_error']) {
    await show(`${t}, last 7 days`, [t], `
      select split_part(split_part(coalesce(path, '-'), '?', 1), '/', 2) as part, count(*)::int as n, max(at)::date as newest,
        count(distinct md5(coalesce(message, '')))::int as different from ${t} where at > now() - interval '7 days' group by 1 order by 2 desc limit 20`);
    if (await has(t)) for (const r of await sql.unsafe(`select split_part(split_part(coalesce(path, '-'), '?', 1), '/', 2) as part, message, count(*)::int as n, min(at) as first, max(at) as last from ${t} where at > now() - interval '7 days' group by 1, 2 order by 3 desc limit 12`)) {
      console.log(' ', r.part, r.n, r.first.toISOString().slice(0, 16), r.last.toISOString().slice(0, 16), shape(r.message));
    }
  }
} catch (e) { console.log('ERROR', String(e.message).slice(0, 200)); }
await sql.end();
