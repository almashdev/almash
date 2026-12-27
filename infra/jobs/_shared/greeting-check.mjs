// REQ-132: will the greeting of the next holiday go out? Opens it for noon of that day inside a transaction that is always taken back,
// so nothing is stored or sent. Prints yes or no, the holiday and its day: no person, address or number. Usage: node greeting-check.mjs
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const yn = (v) => (v ? 'yes' : 'no');
const undo = new Error('taken back');
try {
  const [s] = await sql`select (select version from app.schema_marker) as schema, (select enabled from app.greeting_settings) as enabled,
    (select min(d.on_date)::text from app.greeting_date d join app.greeting_holiday h on h.code = d.code where h.enabled and d.on_date > (now() at time zone 'America/Toronto')::date) as day`;
  const [f] = await sql`select to_regprocedure('app.text_stops_known()') is not null as has`;
  const stops = f.has ? yn((await sql`select app.text_stops_known() as ok`)[0].ok) : 'no list here';
  console.log(`schema ${s.schema}; switched on: ${yn(s.enabled)}; STOP list known: ${stops}; next holiday: ${s.day}`);
  await sql.begin(async (tx) => {
    const [r] = await tx`select app.greeting_open(((${s.day}::text || ' 12:00')::timestamp) at time zone 'America/Toronto') as said`;
    const [code, n] = String(r.said).split(': ');
    const [run] = await tx`select offer ? 'code' as gift from app.greeting_run where on_date = ${s.day}::text::date`;
    console.log(`on that day: ${code}; opens: ${yn(run)}; with a code: ${yn(run?.gift)}; somebody to greet: ${yn(Number(n) > 0)}`);
    throw undo;
  });
} catch (e) { if (e !== undo) { console.log('failed:', e.code ?? 'no answer', String(e.message).slice(0, 160)); process.exitCode = 1; } }
await sql.end();
