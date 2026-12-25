// Stores our mailing address in the setting each brand keeps it in (REQ-118, REQ-119, REQ-130). The value is in the file "value"
// beside this script; only its length is printed. Usage: node mail-address.mjs <slug>
// On some brands an empty address is what holds marketing email back: give such a brand its own switch, off, before running this.
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
const WHERE = {
  adrunners: ['setting', 'mail_address'], ajar: ['setting', 'invite_mail_address'], almash: ['setting', 'mailing_address'], boook: ['setting', 'supply_mail_address'],
  buyback: ['setting', 'company_address'], cleanguys: ['settings', 'mailing_address'], tokenrocket: ['setting', 'brand.mailing_address']
};
const zillions = process.argv[2] === 'zillions'; // the footer of its emails and its invoices, inside two settings
const [table, key] = zillions ? ['settings', 'email and invoice'] : WHERE[process.argv[2]] ?? [], value = readFileSync(new URL('./value', import.meta.url), 'utf8').trim();
if (!key) { console.log('refused: this brand has no mailing address setting'); process.exit(1); }
if (value.length < 20 || value.length > 150 || /[\r\n<>]/.test(value)) { console.log('refused: the value is not one line of address'); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const [row] = zillions ? await sql`update zil.settings set updated_at = now(), value = case key
      when 'email' then jsonb_set(value, '{footer_address}', to_jsonb('Zillions, ' || ${value}::text)) else jsonb_set(value, '{address}', to_jsonb(${value}::text)) end
    where key in ('email', 'invoice') returning length(${value}::text) as n` : await sql`update ${sql(`app.${table}`)} set value = to_jsonb(${value}::text) where key = ${key} returning length(value #>> '{}') as n`;
  console.log(row ? `${key}: set, ${row.n} characters` : `${key}: no such setting`);
  if (!row) process.exitCode = 1;
} catch (e) { console.log('failed:', e.code ?? 'no answer'); process.exitCode = 1; }
await sql.end();
