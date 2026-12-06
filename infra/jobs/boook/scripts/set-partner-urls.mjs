// Sets the two Boook cross-sell settings (owner, Dec 6). Safe to run again. Boats and tickets stay empty.
import postgres from 'postgres';
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const rows = [['partner_cars_url', 'https://carmacars.ca'], ['partner_chauffeur_url', 'https://carmacars.ca/chauffeur']];
for (const [key, val] of rows) {
  const r = await sql`update app.setting set value = ${sql.json(val)} where key = ${key} returning key`;
  console.log(key, r.length ? 'set' : 'NOT FOUND');
  if (!r.length) process.exitCode = 1;
}
await sql.end();
