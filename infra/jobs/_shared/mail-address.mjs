// Stores our mailing address in one setting of a brand (REQ-118, REQ-119, REQ-130). The value is in the file "value" beside this script;
// only its length is printed. Usage: node mail-address.mjs <setting key> [settings table]
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
const key = process.argv[2], table = process.argv[3] ?? 'setting', value = readFileSync(new URL('./value', import.meta.url), 'utf8').trim();
if (!/^[a-z_.]+$/.test(key ?? '') || !/^settings?$/.test(table) || value.length < 20 || value.length > 150 || /[\r\n<>]/.test(value)) { console.log('refused: the value is not one line of address'); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const [row] = await sql`update app.${sql(table)} set value = to_jsonb(${value}::text) where key = ${key} returning length(value #>> '{}') as n`;
  console.log(row ? `${key}: set, ${row.n} characters` : `${key}: no such setting`);
  if (!row) process.exitCode = 1;
} catch (e) { console.log('failed:', e.code ?? 'no answer'); process.exitCode = 1; }
await sql.end();
