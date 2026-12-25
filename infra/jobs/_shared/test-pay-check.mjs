// Read only, counts only: rows that carry a test card id (provider "fake", or an id with "fake_" in it) in every money table,
// how each outbox sent its mail, and how many files the records name and how many of those the site's own storage holds. Prints table names, statuses and numbers, never a value from a row: the log is public.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1, connection: { row_security: 'off' } });   // off: a row rule that would hide rows is an error, not a zero
const word = (v) => (/^[a-z_ -]{1,30}$/i.test(String(v ?? '')) ? String(v) : 'other');
try {
  const cols = await sql`select c.table_schema as s, c.table_name as t, array_agg(c.column_name::text) as cols from information_schema.columns c
    join information_schema.tables b using (table_schema, table_name) where b.table_type = 'BASE TABLE' and c.table_schema !~ '^(pg_|information_schema$|auth$|storage$)' group by 1, 2 order by 1, 2`;
  let found = 0, looked = 0;
  for (const { s, t, cols: c } of cols) {
    const name = sql`${sql(s)}.${sql(t)}`;
    if (/(payment|payout|tip|hold|deposit|subscription|plan|purchase|order|invoice|refund|booking|charge|card)/.test(t) && !/(setting|audit|catalog|template)/.test(t)) {
      looked++;
      const ids = c.filter((x) => /(provider|_id$|^ref|_ref$|reference|intent|charge|hold|session)/.test(x));
      if (!ids.length) continue;
      const st = c.includes('status') ? sql`x.status::text` : sql`'all'`;
      const rows = await sql`select ${st} as status, count(*)::int as n from ${name} x
        where exists (select 1 from unnest(array[${ids.map((i) => sql`x.${sql(i)}::text`).flatMap((v, i) => (i ? [sql`,`, v] : [v]))}]) v where v = 'fake' or v ~ '(^|_)fake_') group by 1 order by 1`;
      for (const r of rows) { found += r.n; console.log(`test card: ${s}.${t} ${word(r.status)}: ${r.n}`); }
    }
    if (/^((email|mail|notification)_)?outbox$|^email_jobs?$/.test(t)) {
      const st = c.includes('status') ? sql`x.status::text` : c.includes('sent_at') ? sql`case when x.sent_at is null then 'unsent' else 'sent' end` : sql`'all'`;
      const by = c.includes('provider') ? sql`x.provider::text` : sql`'not recorded'`;
      for (const r of await sql`select ${st} as status, ${by} as by, count(*)::int as n from ${name} x group by 1, 2 order by 1, 2`) console.log(`mail: ${s}.${t} ${word(r.status)}, sent through ${r.by === null ? 'nothing yet' : word(r.by)}: ${r.n}`);
    }
  }
  console.log(`test card rows: ${found} (looked in ${looked} tables)`);
  // a file named by a record but absent from storage was kept in the container's memory only, or is lost
  const may = (await sql`select coalesce((select has_schema_privilege(n.oid, 'usage') and has_table_privilege(o.oid, 'select') from pg_class o join pg_namespace n on n.oid = o.relnamespace where n.nspname = 'storage' and o.relname = 'objects'), false) as ok`)[0].ok;
  if (!may) console.log('files: this role cannot read the list of stored files, so only the records are counted');
  for (const { s, t, cols: c } of cols) for (const k of c.filter((x) => /(^|_)(storage_key|drawn_key|logo_key|file_key)$/.test(x))) {
    const key = sql`x.${sql(k)}`, stored = may ? sql`count(*) filter (where exists (select 1 from storage.objects o where o.name = ${key}))::int` : sql`null::int`;
    const [r] = await sql`select count(*)::int as n, ${stored} as kept from ${sql(s)}.${sql(t)} x where ${key} is not null`;
    console.log(`files: ${s}.${t}.${k}: ${r.n} named${r.kept === null ? '' : `, ${r.kept} in storage, ${r.n - r.kept} missing`}`);
  }
} catch (e) { console.log('ERROR', e.code ?? 'unknown'); process.exitCode = 1; }
await sql.end();
