import { test } from 'node:test';
import assert from 'node:assert/strict';
import { combineEmails, contentRange, CONTENT_END, CONTENT_START, joinDue, markTogether, standsAlone, TOGETHER, TOGETHER_MAX_BYTES } from './combine.ts';
import { FakeSender, runOutbox, type OutboxRow } from './outbox.ts';

const html = (t: string, o: { rows?: boolean; logo?: string; pad?: number } = {}) => {
  const body = `<h1>${t}</h1><a href="https://example.test/${t}">Open</a>${'x'.repeat(o.pad ?? 0)}`;
  return `<html><head><title>${t}</title></head><body><div style="display:none;max-height:0">${t} preview</div><table><tr><td><img src="${o.logo ?? '/a.png'}"></td></tr>`
    + (o.rows ? `${CONTENT_START}<tr><td>${body}</td></tr>${CONTENT_END}` : `<tr><td>${CONTENT_START}${body}${CONTENT_END}</td></tr>`) + '<tr><td>Footer line</td></tr></table></body></html>';
};
const mail = (id: string, o: Partial<OutboxRow> & { code?: string; logo?: string; rows?: boolean; pad?: number } = {}): OutboxRow => ({
  id, to: 'pat@example.test', subject: `Subject ${id}`, text: `${id} words\n\nExample Co\nToronto`, category: 'transactional', attempts: 0, ...o,
  html: markTogether(html(id, o), o.code ?? 'order_update', o.category ?? 'transactional') });
const state = { now: Date.UTC(2026, 10, 12, 15, 0), suppressed: new Set<string>(), sesUsedToday: 0, sesDailyCap: 50, sesEnabled: true };

test('what always goes alone: sign-in, money, papers, late, safety, summaries, marketing', () => {
  for (const c of ['account_sign_in_link', 'account_signin', 'password_reset', 'renter_payment_receipt', 'stay_agreement_signed', 'document_to_sign', 'renter_late_return_first', 'refund_issued', 'admin_digest',
    'status_incident', 'staff_suspended', 'game_code', 'privacy_export', 'job_cancelled', 'balance_due', 'partner_channel_key', 'crypto_seen', 'card_declined']) assert.equal(standsAlone(c, 'transactional'), true, c);
  assert.equal(standsAlone('order_update', 'marketing'), true);
  for (const c of ['order_confirmed', 'request_received', 'chat_reply', 'assigned_job']) assert.equal(standsAlone(c, 'transactional'), false, c);
  // staff read money notices together, and never a sign-in or a paper
  assert.equal(standsAlone('staff_payment_failed', 'staff'), false); assert.equal(standsAlone('staff_document_signed', 'staff'), true);
});
test('a mark needs marked content, and a brand can keep a code out', () => {
  assert.ok(markTogether(html('a'), 'order_update', 'transactional').includes(TOGETHER));
  assert.ok(!markTogether(html('a'), 'order_update', 'transactional', ['order_update']).includes(TOGETHER));
  assert.ok(!markTogether('<body><p>x</p></body>', 'order_update', 'transactional').includes(TOGETHER));
  assert.equal(contentRange('<p>nothing</p>'), null);
});
test('one email: one header, one footer, every heading and button, all subjects in the preview', () => {
  for (const rows of [false, true]) {
    const m = combineEmails([mail('one', { rows }), mail('two', { rows, subject: 'A & B' }), mail('three', { rows })]);
    assert.equal(m.subject, 'Subject one, and 2 more updates');
    for (const s of [/<\/html>/g, /Footer line/g, /<img/g]) assert.equal(m.html.match(s)!.length, 1, String(s));
    for (const t of ['one', 'two', 'three']) assert.ok(m.html.includes(`https://example.test/${t}`) && m.html.includes(`<h1>${t}</h1>`), t);
    assert.ok(m.html.includes('Subject one | A &amp; B | Subject three')); assert.ok(m.html.includes('<title>Subject one, and 2 more updates</title>'));
    assert.equal(m.html.includes('</tr><tr><td class="px"') || m.html.includes(`${CONTENT_END}<tr><td class="px"`), rows);
    assert.equal(m.text.match(/Example Co/g)!.length, 1); assert.match(m.text, /two words/); assert.match(m.text, /Toronto\n$/);
  }
  assert.equal(combineEmails([mail('a'), mail('b')]).subject, 'Subject a, and 1 more update');
  assert.equal(combineEmails([mail('a', { subject: 'We sent your request: Cordless drill with two batteries and a case' }), mail('b')]).subject, 'We sent your request: Cordless drill with two batteries..., and 1 more update');
  assert.throws(() => combineEmails([]));
});
test('only the same person, sender look, kind and answer address are joined', () => {
  const ids = (r: OutboxRow[]) => joinDue(r).map((g) => g.of.map((x) => x.id).join('+'));
  assert.deepEqual(ids([mail('a'), mail('b', { to: ' PAT@example.test' }), mail('c', { to: 'sam@example.test' })]), ['a+b', 'c']);
  assert.deepEqual(ids([mail('a'), mail('b', { category: 'staff' })]), ['a', 'b']);
  assert.deepEqual(ids([mail('a'), mail('b', { replyTo: 'desk@example.test' })]), ['a', 'b']);
  assert.deepEqual(joinDue([{ ...mail('a'), sender: 'One' }, { ...mail('b'), sender: 'Two' }]).length, 2);
  assert.deepEqual(ids([mail('a'), mail('b', { logo: '/store.png' })]), ['a', 'b']);
  assert.deepEqual(ids([mail('a'), mail('b', { code: 'account_sign_in_link' }), mail('c')]), ['a+c', 'b']);
  assert.deepEqual(ids([mail('a'), mail('b', { attempts: 1 }), mail('c', { unsubscribeUrl: 'https://example.test/u' })]), ['a', 'b', 'c']);
  assert.deepEqual(ids([mail('a', { pad: TOGETHER_MAX_BYTES / 2 }), mail('b', { pad: TOGETHER_MAX_BYTES / 2 }), mail('c')]), ['a', 'b+c']);
});
test('the runner sends one and reports every email inside it, sent or failed', async () => {
  const ses = new FakeSender();
  let o = await runOutbox([mail('a'), mail('b'), mail('c', { to: 'sam@example.test' })], 'Shop <hi@example.test>', { ses }, state);
  assert.equal(ses.sent.length, 2); assert.equal(ses.sent[0]!.subject, 'Subject b, and 1 more update', 'the newest is on top');
  assert.ok(ses.sent[0]!.html.indexOf('<h1>b</h1>') < ses.sent[0]!.html.indexOf('<h1>a</h1>'));
  assert.deepEqual(o.map((x) => [x.id, x.status, (x as { messageId?: string }).messageId]), [['a', 'sent', 'fake-1'], ['b', 'sent', 'fake-1'], ['c', 'sent', 'fake-2']]);
  ses.failWith = { error: 'busy' };
  o = await runOutbox([mail('a'), mail('b')], 'x', { ses }, state);
  assert.deepEqual(o.map((x) => [x.id, x.status]), [['a', 'retry'], ['b', 'retry']]);
  // a bounced address gets neither, and one place in the day's limit is enough for two emails
  o = await runOutbox([mail('a'), mail('b')], 'x', { ses }, { ...state, suppressed: new Set(['pat@example.test']) });
  assert.deepEqual(o.map((x) => [x.id, x.status]), [['a', 'suppressed'], ['b', 'suppressed']]);
  ses.failWith = null;
  o = await runOutbox([mail('a'), mail('b')], 'x', { ses }, { ...state, sesDailyCap: 1 });
  assert.deepEqual(o.map((x) => x.status), ['sent', 'sent']);
});
