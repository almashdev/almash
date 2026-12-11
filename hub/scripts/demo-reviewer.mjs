#!/usr/bin/env node
// The App Review demo login (REQ-097). Run by the owner with the owner database role; nothing runs it automatically.
//   DATABASE_URL=... node scripts/demo-reviewer.mjs provision <business> <email> "<name>" [days 1-30, default 14]   (prints a password once; one account per brand)
//   DATABASE_URL=... node scripts/demo-reviewer.mjs on | off | status
// The fixed second-step code is the hub env HUB_DEMO_2FA_CODE (6 digits), never this repo. Off or expired ends every demo session.
import { randomBytes, scrypt } from 'node:crypto';
import postgres from 'postgres';

const args = process.argv.slice(2);
const cmd = args[0], business = cmd === 'provision' ? args[1] : undefined;
const [email, name, days] = cmd === 'provision' ? args.slice(2) : [];
if (!process.env.DATABASE_URL || !['provision', 'on', 'off', 'status'].includes(cmd ?? '') || (cmd === 'provision' && (!business || !email || !name))) {
  console.error('usage: DATABASE_URL=... demo-reviewer.mjs provision <business> <email> "<name>" [days] | on | off | status'); process.exit(2);
}
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  if (cmd === 'provision') {
    const pw = randomBytes(15).toString('base64').replace(/[+/=]/g, '').slice(0, 16).replace(/(.{4})(?!$)/g, '$1-');
    const salt = randomBytes(16);
    const key = await new Promise((res, rej) => scrypt(pw.normalize('NFKC'), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 32768 * 8 * 2 }, (e, k) => (e ? rej(e) : res(k))));
    await sql`select app._demo_provision(${email}, ${name}, ${`scrypt$32768$8$1$${salt.toString('base64')}$${key.toString('base64')}`}, ${Number(days ?? 14)}, ${business})`;
    console.log(`Demo account ready (the switch is separate: run "on"). Password (shown once): ${pw}`);
  } else if (cmd === 'status') {
    const [r] = await sql`select (select value #>> '{}' from hub.setting where key = 'demo.enabled') as enabled, (select json_agg(json_build_object('email', email, 'expires', demo_expires_at, 'business', (select string_agg(business, ',') from hub.membership m where m.staff_id = hub.staff.id))) from hub.staff where is_demo) as accounts`;
    console.log(JSON.stringify(r));
  } else {
    await sql`select app._demo_switch(${cmd === 'on'})`;
    console.log(`Demo login is ${cmd}.`);
  }
} finally { await sql.end(); }
