// REQ-153: keeps one assistant's week: ANSWERS="2027-01-04 chatgpt ajar=3,7 boook=-" (the numbers of the fixed questions that named
// each business, or - for none). Safe to run again: the same week is replaced. Prints what was kept.
import postgres from 'postgres';
const [day, engine, ...rest] = process.env.ANSWERS.split(' ');
const named = Object.fromEntries(rest.map((x) => { const [b, n] = x.split('='); return [b, n === '-' ? [] : n.split(',').map(Number)]; }));
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const [r] = await sql`select app.found_answers_save(null, ${engine}, ${day}, ${sql.json(named)}) as n`;
console.log(`kept ${r.n}: ${engine}, ${day}`, JSON.stringify(named));
await sql.end();
