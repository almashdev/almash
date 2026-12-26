// Jobs test-people and test-people-off: made-up people on the live CleanGuys site, so its signed-in pages can be looked at in a
// browser (REQ-114). HASHES holds the SHA-256 of three one-use sign-in links (the client, crew A, crew B) that the tester made and
// keeps; the log is public, so no link, id or row is printed. Every address is Amazon's mailbox simulator: no person gets an email,
// and a sent email proves that mail leaves the site. The jobs are 200 days away, so no reminder or start alert is due. "off" removes
// all of it; the client's sign-in is removed by "Delete my account" on the site.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
const at = (who) => `success+cleanguys-test-${who}@simulator.amazonses.com`;
const client = at('client'), crews = { a: at('crew-a'), b: at('crew-b') }, all = [client, ...Object.values(crews)], slugs = ['signin-test-a', 'signin-test-b'];
const [forClient, forA, forB] = (process.env.HASHES ?? '').split(',');

async function remove(q) {
  const mail = await q`select status, count(*)::int as n from app.notification_outbox where to_address = any(${all}) group by 1 order by 1`;
  for (const m of mail) console.log(`emails to the test people, ${m.status}: ${m.n}`);
  await q`delete from app.notification_outbox where to_address = any(${all})`;
  await q`update public.cleanguys_jobs set quote_id = null where customer_email = ${client}`;
  await q`update public.cleanguys_quotes set job_id = null where customer_email = ${client}`;
  const jobs = await q`delete from public.cleanguys_jobs where customer_email = ${client} returning id`;
  await q`delete from public.cleanguys_quotes where customer_email = ${client}`;
  await q`delete from public.cleanguys_customers where email = ${client}`;
  const fleets = await q`delete from public.cleanguys_fleets where slug = any(${slugs}) returning id`;
  await q`delete from app.client_login where email = ${client}`;
  console.log(`removed: ${jobs.length} test jobs, ${fleets.length} test crews`);
}
try {
  await sql.begin(async (q) => {
    await remove(q);
    if (!forB) return;
    const [who] = await q`insert into public.cleanguys_customers (name, email, city) values ('Test Client', ${client}, 'Oakville') returning id`;
    const made = {};
    for (const [k, slug] of [['a', slugs[0]], ['b', slugs[1]]]) {
      const [f] = await q`insert into public.cleanguys_fleets (slug, name, owner_email, contact_name, status, plan, services, service_areas)
        values (${slug}, ${`Test Crew ${k.toUpperCase()}`}, ${crews[k]}, 'Test Crew', 'active', 'free', '{}', '{}') returning id`;
      await q`insert into app.sub_document (fleet_id, kind, file_key, status, expires_on) select ${f.id}, k, 'sub-docs/test/none.pdf', 'approved', current_date + 400 from unnest(array['insurance', 'wsib']) k`;
      made[k] = f.id;
    }
    const quote = async (number, sure) => (await q`insert into public.cleanguys_quotes (customer_email, customer_name, service_type, number, status, total_cents, deposit_cents, signed_at, deposit_paid_at)
      values (${client}, 'Test Client', 'window_cleaning', ${number}, 'accepted', 10000, 2500, ${sure ? q`now()` : null}, ${sure ? q`now()` : null}) returning id`)[0].id;
    const good = await quote('Q-TEST-1', true), open = await quote('Q-TEST-2', false);
    // A1: good to go. A2: not signed, deposit not paid. B1: the other crew's
    for (const [n, crew, days, quoteId] of [['TEST-A1', made.a, 200, good], ['TEST-A2', made.a, 201, open], ['TEST-B1', made.b, 202, null]])
      await q`insert into public.cleanguys_jobs (job_number, customer_id, customer_email, fleet_id, status, service_address, service_type, scheduled_date, scheduled_time_start, scheduled_time_end, quoted_amount_cad, fleet_payout_cad, quote_id)
        values (${n}, ${who.id}, ${client}, ${crew}, 'scheduled', ${q.json({ line1: '1 Test Lane', city: 'Oakville' })}, 'window_cleaning', (now() at time zone 'America/Toronto')::date + ${days}::int, '09:00', '11:00', 100, 70, ${quoteId})`;
    await q`insert into app.client_login (token_sha256, email, expires_at) values (${forClient}, ${client}, now() + interval '30 minutes')`;
    await q`insert into app.sub_login (token_sha256, fleet_id, expires_at) values (${forA}, ${made.a}, now() + interval '30 minutes'), (${forB}, ${made.b}, now() + interval '30 minutes')`;
    console.log('made: 1 test client, 2 test crews, 3 test jobs; their links work once, for 30 minutes');
  });
} catch (e) { console.log('ERROR, nothing was changed:', e.code ?? 'unknown', e.table_name ?? '', e.column_name ?? '', e.constraint_name ?? ''); process.exitCode = 1; }
await sql.end();
