import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRepo } from '../db/repo.ts';
import { postgresClient } from '../db/postgres.ts';
import { FakeSender, runOutbox, type OutboxRow, type OutboxState, type Outcome } from '../email/outbox.ts';
import { runOutreach } from './server.ts';

// The letters with the real tick, the real sender (runOutbox) and the real question before each one (app.outreach_claim), on a database. Uses the
// helpers of src/sql/tests/72_outreach.sql, so it runs after them (bin/test-sql.sh) and is skipped without a database.
const url = process.env.KIT_TEST_PGURL;
const TUESDAY = '2032-07-06T15:00:00Z', EVENING = '2032-07-07T02:00:00Z', WEDNESDAY = '2032-07-07T15:00:00Z';

test('a letter leaves only when the database still says so at that moment', { skip: !url && 'KIT_TEST_PGURL is not set' }, async () => {
  const sql = await postgresClient(url!, { max: 1, onnotice: () => {} });
  const q = async <T = Record<string, unknown>>(text: string, p: unknown[] = []): Promise<T[]> => sql.query<T & Record<string, unknown>>(text, p);
  const repo = createRepo(sql, { schema: 'app' });
  try {
    await q(`insert into app.agent_role (role, label, brief, staff_id, enabled) values ('growth', 'Growth', repeat('Find who to write to. ', 4), test.id('staff:o_agent'), true) on conflict (role) do update set staff_id = excluded.staff_id, enabled = true`);
    await q(`select test.o_kind('press', 'growth')`);
    await q(`select test.o_read('press')`);
    await q(`select test.o_set('{"kind": "press", "enabled": true, "daily_max": 2}')`);
    await q(`update app.outreach_kind set enabled_at = $1::timestamptz - interval '1 hour' where kind = 'press'`, [TUESDAY]);
    for (const n of ['North', 'South', 'West']) await q(`select test.o_seen(test.o_add('press', $1, $2, $3))`, [`${n} Weekly`, `news@${n.toLowerCase()}weekly.test`, `https://${n.toLowerCase()}weekly.test/contact`]);
    // the agent adds one through its own call, and may not say itself that a letter went
    const [item] = await q<{ id: string }>(`insert into app.agent_item (role, source, source_ref, title, status) values ('growth', 'routine', 'outreach:2032-07-06', 'Outreach', 'running') returning id::text`);
    const payload = { role: 'growth', item: item!.id, kind: 'press', organization: 'East Weekly', email: 'news@eastweekly.test', page_url: 'https://eastweekly.test/contact', country: 'CA', opening: '1', role_title: 'Editor' };
    const added = await repo.rpc<{ ok: boolean; id: string }>('outreach_add', { p: payload });
    assert.equal(added.ok, true);
    assert.deepEqual([...await q(`select role, status from app.outreach_contact where id = $1::uuid`, [added.id])], [{ role: 'Editor', status: 'checking' }]);
    assert.equal((await repo.rpc<{ refused?: boolean }>('outreach_add', { p: payload })).refused, true, 'one business is added once');
    assert.equal((await repo.rpc<{ ok: boolean }>('outreach_record', { p: { role: 'growth', item: item!.id, id: added.id, outcome: 'close' } })).ok, true);
    assert.equal((await repo.rpc<{ refused?: boolean }>('outreach_record', { p: { role: 'growth', item: item!.id, id: added.id, outcome: 'sent' } })).refused, true);
    await q(`update app.outreach_contact set proof_at = $1::timestamptz - interval '1 day' where kind = 'press' and status = 'ready'`, [TUESDAY]);
    await q(`insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url) values ('reader@example.test', 'Our news', 'x', 'x', 'marketing', 'kit_news', 'https://tents.test/u?n=1')`);

    const tick = (at: string) => runOutreach({
      db: { run: () => repo.rpc('outreach_run', { p_now: at }), queue: (p) => repo.rpc('outreach_queue', { p }), due: async () => [], checked: async () => null },
      look: { accent: '#123456' }, unsubscribeUrl: (to) => `https://tents.test/u?e=${encodeURIComponent(to)}`, userAgent: 'SampleCheck/1.0'
    });
    const ses = new FakeSender();
    const waiting = async (): Promise<OutboxRow[]> => (await q<{ id: string; to_address: string; subject: string; html: string; body_text: string; unsubscribe_url: string }>(
      `select id::text, to_address, subject, html, body_text, unsubscribe_url from app.notification_outbox where status = 'queued' and template in ('outreach_letter', 'kit_news') order by to_address`))
      .map((r) => ({ id: r.id, to: r.to_address, subject: r.subject, html: r.html, text: r.body_text, category: 'marketing', attempts: 0, unsubscribeUrl: r.unsubscribe_url }));
    // what a business does in its minute job: the rows it read, one pass of the sender, the outcomes written down
    const send = async (at: string, rows: OutboxRow[], claim: OutboxState['mayLeave'] = (id) => repo.rpc<boolean>('outreach_claim', { p_mail_id: id, p_now: at })): Promise<Record<string, Outcome['status']>> => {
      const out = await runOutbox(rows, 'hello@tents.test', { ses }, { now: Date.parse(at), suppressed: new Set(), sesUsedToday: 0, sesDailyCap: 100, sesEnabled: true, mayLeave: claim });
      for (const o of out) {
        if (o.status === 'sent') await q(`update app.notification_outbox set status = 'sent', sent_at = $2::timestamptz, message_id = $3 where id = $1::uuid`, [o.id, at, o.messageId]);
        if (o.status === 'suppressed') await q(`update app.notification_outbox set status = 'suppressed' where id = $1::uuid and status = 'queued'`, [o.id]);
      }
      return Object.fromEntries(out.map((o) => [rows.find((r) => r.id === o.id)!.to, o.status]));
    };

    assert.equal((await tick(TUESDAY)).queued + (await tick(TUESDAY)).queued + (await tick(TUESDAY)).queued, 2, 'two a day, whatever the number of runs');
    const rows = await waiting();
    assert.equal(rows.length, 3);
    assert.deepEqual(Object.values(await send(TUESDAY, rows, async () => { throw new Error('no database'); })), ['held', 'held', 'held'], 'no answer is no yes');
    assert.equal(ses.sent.length, 0);

    // between the tick and the sender one of them became a lead
    await q(`insert into test.o_known (why, email) values ('Already a lead', 'news@northweekly.test')`);
    assert.deepEqual(await send(TUESDAY, rows), { 'news@northweekly.test': 'suppressed', 'news@southweekly.test': 'sent', 'reader@example.test': 'sent' });
    assert.deepEqual(ses.sent.map((m) => m.to), ['news@southweekly.test', 'reader@example.test']);
    assert.match(ses.sent[0]!.html, /1 Sample Street/);
    assert.equal(ses.sent[0]!.headers!['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.equal((await send(TUESDAY, rows))['news@southweekly.test'], 'suppressed', 'the same list read twice sends nothing twice');
    assert.equal(ses.sent.filter((m) => m.to === 'news@southweekly.test').length, 1);

    // a letter that waited until the evening goes another day
    assert.equal((await tick(TUESDAY)).queued, 1);
    assert.deepEqual(await send(EVENING, await waiting()), { 'news@westweekly.test': 'suppressed' });
    await tick(WEDNESDAY);
    assert.deepEqual(await send(WEDNESDAY, await waiting()), { 'news@westweekly.test': 'sent' });
    const sent = await q<{ organization: string }>(`select c.organization from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where m.state in ('sent', 'queued') order by 1`);
    assert.deepEqual(sent.map((r) => r.organization), ['South Weekly', 'West Weekly']);
  } finally {
    await q(`delete from app.notification_outbox where template in ('outreach_letter', 'kit_news')`);
    await q(`delete from app.outreach_contact where kind = 'press'`); await q(`delete from app.outreach_kind where kind = 'press'`);
    await q(`delete from test.o_known where email = 'news@northweekly.test'`);
    await q(`delete from app.agent_item where role = 'growth'`); await q(`delete from app.agent_role where role = 'growth'`);
    await sql.end();
  }
});
