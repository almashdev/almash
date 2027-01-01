// REQ-153: keeps one assistant's week: ANSWERS="2027-01-04 chatgpt ajar=3,7 boook=-" (the numbers of the fixed questions that named
// each business, or - for none). Safe to run again: the same week is replaced. Prints what was kept,
// then the last weekly read of each site and the To dos that are open about it: public facts about our own sites only.
import postgres from 'postgres';
const [day, engine, ...rest] = process.env.ANSWERS.split(' ');
const named = Object.fromEntries(rest.map((x) => { const [b, n] = x.split('='); return [b, n === '-' ? [] : n.split(',').map(Number)]; }));
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const [r] = await sql`select app.found_answers_save(null, ${engine}, ${day}, ${sql.json(named)}) as n`;
console.log(`kept ${r.n}: ${engine}, ${day}`, JSON.stringify(named));
for (const c of await sql`select distinct on (business) business, read_at, addresses, usual, faults, bad_reads from hub.found_check order by business, week_of desc`) console.log('site', JSON.stringify(c));
for (const t of await sql`select business, title, status, opened_at from hub.todo where ext_id like 'hub:found:%' order by opened_at desc limit 20`) console.log('to do', JSON.stringify(t));
await sql.end();
