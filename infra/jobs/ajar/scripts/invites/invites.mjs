// Ajar's invitations to imported shops (REQ-105), from the server's own shell. Prints counts only, never an address or a name.
//   check  how many shops qualify, why the others are held, and what became of the invitations that went out
//   hold   no new invitation, and those in the queue wait
//   go     on: the site sends up to its daily number, only to shops that qualify
//   test   the exact email, about a hidden test shop, to our own inbox and through the site's own mail queue
// Usage: node invites.mjs <check|hold|go|test> [to]
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
const [mode, to] = process.argv.slice(2);
const sql = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} });
try {
  if (!['check', 'hold', 'go', 'test'].includes(mode)) throw new Error('unknown mode');
  if (mode === 'hold' || mode === 'go') await sql`update app.setting set value = ${sql.json(mode === 'go')}, updated_at = clock_timestamp() where key = 'sourced_claim_email_on'`;
  if (mode === 'test') await sql.begin(async (t) => {
    const token = randomBytes(32).toString('hex'), remove = randomBytes(32).toString('hex'), own = 'invite-test@sourced.ajar.rent';
    const text = async (k) => String((await t`select value #>> '{}' as v from app.setting where key = ${k}`)[0]?.v ?? '').trim();
    const address = await text('invite_mail_address'), contact = (await text('invite_contact')) || (await text('support_email'));
    if (!to || address.length < 15 || !contact) throw new Error('the inbox, our mailing address or the contact is missing');
    let [b] = await t`select id from app.source_business where source = 'fixture' and source_ref = 'invite-test'`;
    if (!b) {
      const [a] = await t`insert into app.account (email, name, place_id, lister_status, lister_type, marketing_email) values (${own}, 'Ajar Test Shop', 'toronto', 'approved', 'business', false) returning id`;
      [b] = await t`insert into app.source_business (source, source_ref, name, place_id, account_id, listed, slug) values ('fixture', 'invite-test', 'Ajar Test Shop', 'toronto', ${a.id}, false, 'ajar-test-shop') returning id`;
      await t`insert into app.source_item (business_id, tag, title, category_id) values (${b.id}, 'tools', 'Tools rental', 'tools')`;
    }
    await t`update app.source_business set listed = false, opted_out_at = null, claimed_at = null, claim_token_hash = app.token_hash(${token}), claim_token_expires_at = now() + interval '7 days' where id = ${b.id}`;
    // its own address takes the removal, so our inbox stays reachable; "queued" keeps it out of the real invitations
    await t`insert into app.source_claim_mail (business_id, to_email, status, remove_key) values (${b.id}, ${own}, 'queued', ${remove}) on conflict (business_id) do update set status = 'queued', remove_key = ${remove}`;
    const fill = (s, e = (x) => x) => s.replaceAll('__TOKEN__', token).replaceAll('__REMOVE__', remove).replaceAll('__ADDRESS__', () => e(address.replace(/\.$/, ''))).replaceAll('__CONTACT__', () => e(contact));
    const m = JSON.parse(readFileSync(new URL('./test-email.json', import.meta.url), 'utf8')), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    await t`insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url, template, from_address, reply_to)
      values (${to}, ${m.subject}, ${fill(m.html, esc)}, ${fill(m.text)}, 'marketing', ${fill(m.unsubscribe_url)}, 'invite_test', ${await text('invite_from_address')}, ${await text('support_email')})`;
  });
  const { address, contact, from, sample, ...c } = (await sql`select app.invite_counts() as c`)[0].c;
  const [last] = await sql`select status, last_error is not null as error, sent_at from app.notification_outbox where template = 'invite_test' order by created_at desc limit 1`;
  console.log(JSON.stringify({ ...c, has_address: String(address).length >= 15, proofs: (await sql`select count(*)::int n from app.source_claim_mail where proof is not null`)[0].n, last_test: last ?? null }));
} catch (e) { console.log('failed:', e.code ?? e.message, e.code ? (e.constraint_name ?? '') : ''); process.exitCode = 1; }
await sql.end();
