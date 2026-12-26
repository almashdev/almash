import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { open } from '../crypto/enc.ts';
import { signRequest as businessSigns } from '../../../../packages/kit/src/internal/sign.ts';
import { verifyRequest } from '../internal/sign.ts';

// REQ-024: infra/jobs/hub/hub-link.mjs connects a business to the hub. The secret it hands to the business must open the
// hub's door when the business signs with the kit, the hub's own keys must be readable by the hub, and a second run changes nothing.
const admin = process.env.HUB_TEST_PGURL;
test('hub-link: a connected business is let in, and a second run changes nothing', { skip: !admin && 'HUB_TEST_PGURL is not set' }, async () => {
  const { link } = (await import(new URL('../../../../infra/jobs/hub/hub-link.mjs', import.meta.url).href)) as { link: (sql: unknown, plan: object[], mode: string, key: Buffer, give?: (l: string) => void) => Promise<void> };
  const run = async (sql: unknown, plan: object[], mode: string, key: Buffer) => { const out: string[] = []; await link(sql, plan, mode, key, (l) => out.push(l)); return out; };
  const root = postgres(admin!, { max: 1, onnotice: () => {} });
  const db = `hub_link_${process.pid}`;
  await root.unsafe(`create database ${db}`);
  const url = new URL(admin!); url.pathname = `/${db}`;
  const sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
  try {
    const file = (n: string) => readFileSync(new URL(`../../../db/migrations/${n}`, import.meta.url), 'utf8');
    const cut = (s: string, from: string, to: string) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)) + to.length);
    const base = file('0001_foundation.sql'), jobs = file('0006_owner_jobs.sql');
    await sql.unsafe(`create schema hub; create schema app;
      create function app._act(uuid) returns void language sql as 'select'; create function app._require_owner(uuid) returns void language sql as 'select';
      create function app._audit_write(text, text, text, text, jsonb) returns void language sql as 'select';
      create table hub.sync_state (business text, stream text, last_ok_at timestamptz, fail_count int, last_error text);
      create table hub.text_stop_push (business text, sent_at timestamptz, error text);
      create table hub.business_script (business text, scripts jsonb);
      create table hub.audit_log (id int, at timestamptz default now(), action text, target_kind text, business text, detail jsonb);
      ${cut(base, 'create table hub.business', '\n);')} ${cut(base, 'create table hub.service_key', '\n);')} ${cut(jobs, 'create function app.service_key_add', 'end $$;')}`);
    const key = randomBytes(32);
    const plan = [{ slug: 'ajar', name: 'Ajar', domain: 'example.test', live: true, in: '', out: '' }];
    assert.deepEqual(await run(sql, plan, 'check', key), []);
    assert.equal((await sql`select 1 from hub.business`).length, 0);
    const lines = (await run(sql, plan, 'link', key)).map((l) => l.split(' ') as [string, string, string, string]);
    assert.deepEqual(lines.map((l) => l.slice(0, 2)), [['ajar', 'in'], ['ajar', 'out']]);
    const [, , id, secret] = lines[1]!;
    const lookup = async (k: string) => {
      const [r] = await sql`select business, direction, secret_enc from hub.service_key where key_id = ${k}`;
      return r ? { business: r.business as string, direction: r.direction as 'biz_to_hub', secret: open(key, r.secret_enc as Buffer, `service-key:${k}`) } : null;
    };
    const headers = businessSigns({ keyId: id, secret, method: 'POST', pathAndQuery: '/internal/v1/comms/text', body: '{}' });
    const sent = new Headers(headers as unknown as Record<string, string>);
    const seen = await verifyRequest({ get: (n) => sent.get(n), method: 'POST', pathAndQuery: '/internal/v1/comms/text', body: '{}', direction: 'biz_to_hub', lookup });
    assert.equal(seen.ok, true);
    const again = [{ ...plan[0]!, in: lines[0]![2], out: id }];
    // REQ-132: the check says when a business took the STOP list, or the kind of failure, and never a number
    await sql`insert into hub.text_stop_push values ('ajar', null, 'not_found: +15550100 is not here')`;
    // REQ-135: it says how many call scripts there are and when a save left fewer, and never their words
    await sql`insert into hub.business_script values ('ajar', '{"situations": [{"title": "Kept"}], "faq": []}')`;
    await sql`insert into hub.audit_log values (1, '2026-12-01T10:00:00Z', 'row_update', 'business_script', 'ajar', '{"before": {"scripts": {"situations": [], "faq": [{"q": "Secret words"}]}}, "after": {"scripts": {"situations": [{"title": "Kept"}], "faq": []}}}'),
      (2, now(), 'row_update', 'business_script', 'ajar', '{"before": {"scripts": {"situations": [], "faq": []}}, "after": {"scripts": {"situations": [{"title": "Kept"}], "faq": []}}}')`;
    const said: string[] = [], log = console.log;
    console.log = (l: string) => { said.push(l); };
    try { await run(sql, again, 'check', key); } finally { console.log = log; }
    assert.equal(JSON.parse(said[0]!).stop_list, 'refused, last taken never: not_found');
    assert.ok(!said.join().includes('5550100'));
    assert.equal(JSON.parse(said[0]!).call_scripts, '1 situations, 0 questions');
    assert.deepEqual(JSON.parse(said[0]!).scripts_lost, ['2026-12-01T10:00:00.000Z: situations 0 to 1, questions 1 to 0']);
    assert.ok(!/Kept|Secret words/.test(said.join()));
    assert.deepEqual(await run(sql, again, 'link', key), []);
    assert.equal((await sql`select 1 from hub.service_key`).length, 2);
  } finally {
    await sql.end();
    await root.unsafe(`drop database if exists ${db} with (force)`);
    await root.end();
  }
});
