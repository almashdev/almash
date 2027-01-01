import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { test } from 'node:test';
import { interacSigned } from '../payments/interac-dkim.ts';
import { decodeWords, htmlToText, oneAddress, readMail } from './mime.ts';
import { isSecret, redact } from './redact.ts';
import { signMail, takeMail, type MailIn } from './route.ts';
import { newWords, sortMail } from './sort.ts';

const NOW = Date.parse('2026-12-20T15:00:00Z'), SECRET = 'a sentence of more than 32 characters for tests';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const dns = async () => [[`v=DKIM1; k=rsa; p=${publicKey.export({ format: 'der', type: 'spki' }).toString('base64')}`]];
const BODY = "Hi,\r\n\r\nYou've received $250.00 (CAD) from ZOE OBRIEN and it has been automatically deposited.\r\nMessage: KT-1001\r\nReference Number: C1A2B3C4D5\r\n";

/** An email with a DKIM signature as Interac makes it (relaxed/relaxed). */
function signed(o: { from?: string; to?: string; body?: string; d?: string; h?: string; tag?: string } = {}): string {
  const h: Record<string, string> = { from: o.from ?? '"Interac" <notify@payments.interac.ca>', to: o.to ?? 'pay@shop.example', subject: 'Interac e-Transfer: funds deposited', date: 'Sun, 20 Dec 2026 14:59:00 +0000', 'message-id': '<n1@payments.interac.ca>' };
  const body = o.body ?? BODY, canon = `${body.split('\r\n').map((l) => l.replace(/[ \t]+/g, ' ').replace(/ $/, '')).join('\r\n').replace(/(\r\n)+$/, '')}\r\n`;
  const names = (o.h ?? 'from:to:subject:date').split(':');
  const head = `v=1; a=rsa-sha256; c=relaxed/relaxed; d=${o.d ?? 'payments.interac.ca'}; s=s1; h=${names.join(':')};${o.tag ?? ''} bh=${createHash('sha256').update(canon).digest('base64')}; b=`;
  const b = sign('sha256', Buffer.from([...names.map((n) => `${n}:${h[n]}`), `dkim-signature:${head}`].join('\r\n')), privateKey).toString('base64');
  return `DKIM-Signature: ${head}${b}\r\n${Object.entries(h).map(([k, v]) => `${k[0]!.toUpperCase()}${k.slice(1)}: ${v}`).join('\r\n')}\r\n\r\n${body}`;
}
const check = (raw: string) => interacSigned(raw, { to: ['pay@shop.example'], txt: dns, now: NOW });

test('Interac\'s own signature is accepted, and every change to the email is not', async () => {
  assert.deepEqual(await check(signed()), { ok: true, why: 'signed by payments.interac.ca' });
  assert.equal((await check(signed().replace('$250.00', '$950.00'))).why, 'the body is not the one signed');
  assert.equal((await check(signed().replace('Subject: Interac', 'Subject: INTERAC'))).ok, false);
  assert.equal((await check(signed({ from: 'notify@interac.ca.example.com' }))).why, 'not from an Interac address');
  assert.equal((await check(signed({ to: 'pay@other.example' }))).why, 'not sent to the address customers pay to');
  assert.equal((await check(signed({ d: 'example.com' }))).why, 'no Interac signature');
  assert.equal((await check(signed({ h: 'from:subject' }))).why, 'does not sign the sender, recipient and subject');
  assert.equal((await check(signed({ tag: ' l=10;' }))).why, 'signs only a part of the body');
  assert.equal((await check(signed({ tag: ' x=1000;' }))).why, 'signature expired');
  assert.equal((await check(signed({ tag: ' x=never;' }))).why, 'signature expired');
  assert.equal((await check(`To: someone@example.com\r\n${signed()}`)).why, 'not exactly one to header');
  assert.equal((await interacSigned(signed(), { to: ['pay@shop.example'], txt: async () => { throw new Error('no'); }, now: NOW })).ok, false);
});

test('an email is read: folded and encoded headers, parts, the longer text', () => {
  const m = readMail(['From: =?UTF-8?Q?Zo=C3=AB?= <Zoe@Example.com>', 'To: desk@shop.example', 'Subject: =?utf-8?B?S1QtMTAwMQ==?=', ' and more', 'Message-ID: <a@b>', 'Content-Type: multipart/mixed; boundary="X"', '', 'before',
    '--X', 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', '<style>p{}</style><p>Caf=C3=A9 &amp; tea</p>=', '<p>Two</p>', '--X', 'Content-Type: text/plain', 'Content-Disposition: attachment; filename=a.txt', '', 'not the words', '--X', 'Content-Type: message/rfc822', '', 'Subject: inner', '', 'somebody else', '--X--', 'after'].join('\r\n'))!;
  assert.equal(m.from, 'zoe@example.com'); assert.equal(m.fromName, 'Zo\u00eb'); assert.equal(m.subject, 'KT-1001 and more');
  assert.equal(m.text, 'Caf\u00e9 & tea\n\nTwo');
  assert.equal(readMail('Subject: x\n\nno sender'), null);
  assert.equal(decodeWords('plain'), 'plain');
});
test('the address is what is inside the brackets, and only one', () => {
  assert.equal(oneAddress('"notify@interac.ca" <a@b.co>'), 'a@b.co');
  assert.equal(oneAddress('notify@interac.ca <a@b.co>'), '');
  assert.equal(oneAddress('a@b.co, c@d.co'), '');
});
test('a hostile email takes no time', () => {
  const t = Date.now(), head = 'From: a@b.co\nMessage-ID: <x>\n';
  for (const bad of ['<!--'.repeat(400_000), '<script'.repeat(300_000), '&#1'.repeat(500_000), '<'.repeat(1_500_000)]) htmlToText(bad);
  for (const bad of [`${head}Subject: ${'=?a?q?'.repeat(100_000)}\n\nx`, `${head}Content-Type: multipart/mixed; boundary=a\n\n${'--a\n'.repeat(300_000)}`, `${head}\n${'\n'.repeat(1_500_000)}`, `From: a@b.co${' '.repeat(2000)}${'<'.repeat(1_000_000)}\nMessage-ID: <x>\n\nx`, `Authentication-Results: ${'('.repeat(500_000)}\n${head}\nx`, `${head}To: ${'a'.repeat(900_000)}\n\n$${'1,'.repeat(500_000)}`]) readMail(bad);
  redact('1 '.repeat(500_000)); redact('sin '.repeat(300_000)); redact('4'.repeat(1_000_000));
  assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`);
});
test('numbers and codes that must not be kept are not', () => {
  assert.equal(redact('card 4111 1111 1111 1111, order 1234567890123'), 'card [card number removed], order 1234567890123');
  assert.equal(redact('4111 1111 1111 1111 12/26, 4111-1111-1111-1111 123'), '[card number removed] 12/26, [card number removed] 123');
  assert.equal(isSecret('Hello', 'Your code is 123456'), true);
  assert.equal(redact('My SIN is 123 456 789'), 'My SIN [removed]');
  assert.equal(redact('password: hunter22 ok'), 'password: [removed] ok');
  assert.equal(isSecret('Your verification code', '123456'), true);
  assert.equal(isSecret('Your order', 'It is on its way'), false);
});

const call = (raw: string, o: Partial<MailIn> = {}, h: Record<string, string> = {}) => {
  const time = String(NOW), got: { receipt?: Record<string, unknown>; file?: Record<string, unknown> } = {};
  const req = new Request('https://shop.example/api/inbound/mail', { method: 'POST', body: raw, headers: { 'x-mail-time': time, 'x-mail-signature': signMail(SECRET, time, raw), ...h } });
  return takeMail(req, { secret: SECRET, ours: ['pay@shop.example', 'desk@shop.example'], payTo: ['pay@shop.example'], txt: dns, now: () => NOW, receipt: async (p) => { got.receipt = p; return 'recorded'; }, file: async (p) => { got.file = p; return 'filed'; }, ...o }).then(async (r) => ({ status: r.status, body: await r.json() as Record<string, unknown>, ...got }));
};
test('the door: only our own script, within five minutes', async () => {
  assert.equal((await call(signed())).status, 200);
  assert.equal((await call(signed(), {}, { 'x-mail-signature': 'x' })).status, 403);
  assert.equal((await call(signed(), {}, { 'x-mail-time': String(NOW - 1) })).status, 403);
  assert.equal((await call(signed(), { now: () => NOW + 301_000 })).status, 403);
  assert.equal((await call(signed(), { secret: '' })).status, 403);
  assert.equal((await call(signed(), { secret: 'short' })).status, 403);
});
test('a payment notice is proven and handed on; another email is filed', async () => {
  const a = await call(signed());
  assert.deepEqual(a.receipt, { ref: 'n1@payments.interac.ca', amount_cents: 25000, sender_name: 'ZOE OBRIEN', memo: 'KT-1001', bank_reference: 'C1A2B3C4D5', sent_at: '2026-12-20T14:59:00.000Z', verified: true, sender_check: 'signed by payments.interac.ca', deposited: true });
  assert.equal(a.file, undefined);
  assert.equal((await call(signed().replace('KT-1001', 'KT-1002'))).receipt?.verified, false);
  assert.equal((await call(signed({ body: BODY.replace('KT-1001', 'KT-1001 of $900.00') }))).receipt?.verified, false);
  const b = await call('From: Zoe <zoe@example.com>\r\nTo: Desk <desk@shop.example>\r\nSubject: KT-1001\r\nMessage-ID: <q@e>\r\n\r\nHello');
  assert.equal(b.file?.from, 'zoe@example.com'); assert.equal(b.file?.body, 'Hello'); assert.equal(b.file?.proven, false);
});
test('an out of office answer is a machine, also without the usual header', async () => {
  const from = (h: string, subject = 'Re: Your order') => `From: zoe@example.com\r\nTo: desk@shop.example\r\nSubject: ${subject}\r\nMessage-ID: <v@e>\r\n${h}\r\nI am away until Monday.`;
  assert.equal((await call(from('X-Autoreply: yes\r\n'))).file?.automated, true);
  assert.equal((await call(from('', 'Automatic reply: Your order'))).file?.automated, true);
  assert.equal((await call(from('', 'The office door'))).file?.automated, false);
});
test('an email of Interac that is not read as a payment waits for a person, and a customer who writes about one is filed', async () => {
  const a = await call(signed({ body: 'Votre virement est arriv\u00e9.\r\n' }));
  assert.equal(a.receipt, undefined); assert.equal(a.file?.automated, false);
  const b = await call('From: zoe@example.com\r\nTo: desk@shop.example\r\nSubject: Hi\r\nMessage-ID: <q@e>\r\n\r\nI just sent you an Interac e-transfer of $250 for KT-1001, can you confirm?');
  assert.equal(b.receipt, undefined); assert.match(String(b.file?.body), /can you confirm/);
});
test('only Google\'s own check proves a sender, and the text can always be stored', async () => {
  const mail = (auth: string, body = 'x') => `Authentication-Results: ${auth}\r\nFrom: zoe@example.com\r\nTo: desk@shop.example\r\nMessage-ID: <q@e>\r\n\r\n${body}`;
  assert.equal(readMail(mail('mx.google.com; spf=pass; dmarc=pass (p=NONE) header.from=example.com'))?.proven, true);
  for (const bad of ['mx.google.com; spf=pass smtp.mailfrom=dmarc=pass@evil.example; dmarc=fail', 'mx.google.com; spf=pass smtp.mailfrom="; dmarc=pass"@evil.example', 'mx.google.com; dmarc=pass; dmarc=fail', 'evil.example; dmarc=pass']) assert.equal(readMail(mail(bad))?.proven, false, bad);
  const r = await call(mail('x', `${'a'.repeat(19_999)}\ud83d\ude00 \u0000`));
  assert.equal(String(r.file?.body), 'a'.repeat(19_999));
});
test('an email to another business of the same mailbox is left alone', async () => {
  const r = await call('From: zoe@example.com\r\nTo: desk@other.example\r\nMessage-ID: <q@e>\r\n\r\nHello');
  assert.equal(r.body.skipped, 'not to this business'); assert.equal(r.file, undefined);
});

test('an email is answered unless no customer wrote it; only their new words go on (REQ-142)', async () => {
  const mail = (from: string, subject: string, text: string, more = '') => readMail(`From: ${from}\r\nTo: desk@shop.example\r\nSubject: ${subject}\r\nMessage-ID: <q@e>\r\n${more}\r\n${text}`)!;
  const wants = /\b(book|rent|stay)\b/i;
  for (const [m, why] of [
    [mail('zoe@example.com', 'Question', 'Do you have parking?'), null],
    [mail('zoe@example.com', 'Your invoice from last week', 'I want to book again, what did I pay?'), null],
    [mail('Zoe <zoe@corp.example>', 'Stay in May', 'Can we stay for a week?', 'List-Id: <all.corp.example>\r\nPrecedence: list\r\n'), null],
    [mail('zoe@example.com', 'Re: grow your business', 'Yes please'), null],
    [mail('zoe@example.com', 'Out of office', 'I am away. You can book a time.', 'Auto-Submitted: auto-replied\r\n'), 'automatic'],
    [mail('hello@shop.example.net', 'Weekend deals', 'Big sale', 'List-Unsubscribe: <https://x.example/u>\r\n'), 'automatic'],
    [mail('no-reply@service.example', 'Your receipt from Service', 'Paid $5'), 'receipt'],
    [mail('mailer-daemon@example.net', 'Undelivered', 'It came back'), 'automatic'],
    [mail('sam@agency.example', 'Hello', 'We get you on the first page of Google with our SEO services'), 'pitch'],
    [mail('notify@payments.interac.ca', 'Interac e-Transfer', 'You got money'), 'bank'],
  ] as const) assert.equal(sortMail(m, wants), why, m.subject);
  assert.equal(newWords('Yes, that works.\n\nOn Fri, Dec 26, 2026 at 3:10 PM Boook <hello@example.com>\nwrote:\n> Shall we?'), 'Yes, that works.');
  assert.equal(newWords('Is it free?\r\nSent from my iPhone\r\n\r\nFrom: Desk <a@b.example>\r\nSent: Friday\r\nTo: Zoe\r\nold'), 'Is it free?');
  assert.equal(newWords('On my way to you.\nWhere do I park?'), 'On my way to you.\nWhere do I park?');
  assert.equal(newWords('> only a quote'), '> only a quote');
  const r = await call('From: zoe@example.com\r\nTo: desk@shop.example\r\nMessage-ID: <q@e>\r\n\r\nMy card is 4111 1111 1111 1111, ok?\r\n\r\n-----Original Message-----\r\nold');
  assert.equal(r.file?.words, 'My card is [card number removed], ok?'); assert.equal(r.file?.why, null);
  assert.equal((await call('From: other@shop.example\r\nTo: desk@shop.example\r\nMessage-ID: <q@e>\r\n\r\nA copy')).file?.why, 'automatic');
  // the emails of ours it answers, for the inbox
  assert.equal((await call('From: zoe@example.com\r\nTo: desk@shop.example\r\nMessage-ID: <q@e>\r\nIn-Reply-To: <a1@mail>\r\nReferences: <a0@mail>\r\n <a1@mail>\r\n\r\nYes')).file?.in_reply_to, '<a1@mail> <a0@mail> <a1@mail>');
  assert.equal(r.file?.in_reply_to, null);
});

test('a customer who writes about a code is answered without the code; a machine that sends one is not kept', async () => {
  const send = (from: string, text: string) => call(`From: ${from}\r\nTo: desk@shop.example\r\nSubject: Hello\r\nMessage-ID: <q@e>\r\n\r\n${text}`);
  for (const [text, kept] of [['Your door code is not working, we are outside', null], ['My confirmation code is KT-12345, can we change dates?', null], ['I never got the sign-in link', null],
    ['Your code is 123456', 'Your code is [removed]'], ['Reset your password: https://x.example/r?t=1', 'Reset your password: [removed]']] as const) {
    const f = (await send('zoe@example.com', text)).file; assert.equal(f?.words, kept ?? text); assert.equal(f?.why, null);
  }
  const m = (await send('no-reply@service.example', 'Your code is 123456')).file;
  assert.equal(m?.words, null); assert.equal(m?.why, 'code'); assert.equal(m?.body, 'The words are not kept.');
});
