// Owner access for the hub, with no secret passing through anyone: makes the owner account when no staff exists yet,
// then emails the owner a one-time set-password link (hub migration 0026). The password and the link are never printed.
//   DATABASE_URL=... node owner-link.mjs <email> "<name>" <hub base url>
import { createHash, randomBytes, scrypt } from 'node:crypto';
import postgres from 'postgres';

const [email, name, base] = process.argv.slice(2);
if (!email || !name || !/^https:\/\/[a-z0-9.-]+$/.test(base ?? '') || !process.env.DATABASE_URL) {
  console.error('usage: DATABASE_URL=... owner-link.mjs <email> "<name>" https://hub.example');
  process.exit(2);
}
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const [{ n }] = await sql`select count(*)::int as n from hub.staff`;
  if (n === 0) {
    // a random password nobody sees: the link below is the only way to set a real one
    const salt = randomBytes(16);
    const key = await new Promise((res, rej) => scrypt(randomBytes(32).toString('base64'), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 32768 * 8 * 2 }, (e, k) => (e ? rej(e) : res(k))));
    await sql`select app.bootstrap_owner(${email}, ${name}, ${`scrypt$32768$8$1$${salt.toString('base64')}$${key.toString('base64')}`})`;
    console.log('Owner account created.');
  }
  const [row] = await sql`select is_owner, status, totp_confirmed_at is not null as enrolled from hub.staff where email = ${email}`;
  if (!row) { console.error('Staff exist, but none with that address. Nothing changed.'); process.exit(1); }
  console.log(`Account: owner=${row.is_owner} status=${row.status} authenticator=${row.enrolled ? 'set' : 'not set'}`);
  const token = randomBytes(32).toString('base64url');
  const hash = createHash('sha256').update(token).digest('hex');
  await sql`select app._setup_link_issue(${email}, ${hash}, ${`${base}/sign-in/set-password?t=${token}`}, 24)`;
  console.log(`A set-password link was emailed to the owner. It works once and expires in 24 hours.`);
} finally { await sql.end(); }
