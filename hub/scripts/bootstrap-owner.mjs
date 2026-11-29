#!/usr/bin/env node
// The first account, once (app.bootstrap_owner refuses when any staff exists):
//   DATABASE_URL=... node scripts/bootstrap-owner.mjs owner@example.test "Owner Name"
// Prints a setup password once; the owner signs in with it and enrols the authenticator (no skip).
import { randomBytes, scrypt } from 'node:crypto';
import postgres from 'postgres';

const [email, name] = process.argv.slice(2);
if (!email || !name || !process.env.DATABASE_URL) { console.error('usage: DATABASE_URL=... bootstrap-owner.mjs <email> "<name>"'); process.exit(2); }
const pw = randomBytes(15).toString('base64').replace(/[+/=]/g, '').slice(0, 16).replace(/(.{4})(?!$)/g, '$1-');
const salt = randomBytes(16);
const key = await new Promise((res, rej) => scrypt(pw.normalize('NFKC'), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 32768 * 8 * 2 }, (e, k) => (e ? rej(e) : res(k))));
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  await sql`select app.bootstrap_owner(${email}, ${name}, ${`scrypt$32768$8$1$${salt.toString('base64')}$${key.toString('base64')}`})`;
  console.log(`Owner created. Setup password (shown once): ${pw}`);
} finally { await sql.end(); }
