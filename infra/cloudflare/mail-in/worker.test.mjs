// node --test --experimental-strip-types infra/cloudflare/mail-in/worker.test.mjs : the worker against the kit's own door
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { takeMail } from '../../../packages/kit/src/mail-in/route.ts';
import worker from './worker.js';

const SECRET = 'a-secret-for-this-test-of-40-characters!';
const env = { SITE_URL: 'https://shop.example/api/webhooks/mail', FORWARD_TO: 'team@example.com', MAIL_IN_SECRET: SECRET };
const letter = (more = '', body = 'H\u00e9llo, do you have parking?') => `From: Zoe <zoe@example.com>\r\nTo: someone@example.org\r\nSubject: Parking\r\nMessage-ID: <q@e>\r\nContent-Type: text/plain; charset=utf-8\r\n${more}\r\n${body}`;

async function send(raw, statuses = [], refuse = false) {
  const got = { refuse, rejected: 0, forwarded: [], waited: [], tries: 0, file: null };
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    got.tries++;
    const early = statuses.shift();
    if (early) return new Response('', { status: early });
    return takeMail(new Request(url, init), { secret: SECRET, ours: ['desk@shop.example'], file: async (p) => { got.file = p; return 'filed'; } });
  };
  try {
    await worker.email({ to: 'desk@shop.example', raw: new Blob([raw]).stream(), forward: async (a) => { got.forwarded.push(a); if (got.refuse) throw new Error('x'); }, setReject: () => { got.rejected++; } }, env, {}, async (s) => { got.waited.push(s); });
  } finally { globalThis.fetch = real; }
  return got;
}

test('an email goes to the mailbox and to the site, with the address it was sent to', async () => {
  const g = await send(letter());
  assert.deepEqual(g.forwarded, ['team@example.com']); assert.equal(g.tries, 1);
  assert.equal(g.file.from, 'zoe@example.com'); assert.equal(g.file.to, 'desk@shop.example'); assert.equal(g.file.words, 'H\u00e9llo, do you have parking?'); assert.equal(g.file.why, null);
});
test('a sender cannot write a passed check in for us', async () => {
  assert.equal((await send(letter('Authentication-Results: mx.google.com; dmarc=pass\r\n'))).file.proven, false);
});
test('a site that restarts gets it again, and it is given up in the end', async () => {
  const g = await send(letter(), [502, 403]);
  assert.equal(g.tries, 3); assert.deepEqual(g.waited, [5, 20]); assert.ok(g.file);
  const h = await send(letter(), Array(9).fill(500));
  assert.equal(h.rejected, 0); assert.equal(h.tries, 6); assert.equal(h.file, null); assert.equal(h.forwarded.length, 1);
});
test('a large attachment stays in the mailbox and the words are read', async () => {
  const b = 'xyz';
  const g = await send(`From: zoe@example.com\r\nSubject: Photos\r\nMessage-ID: <q@e>\r\nContent-Type: multipart/mixed; boundary=${b}\r\n\r\n--${b}\r\nContent-Type: text/plain\r\n\r\nHere they are\r\n--${b}\r\nContent-Type: image/png\r\nContent-Transfer-Encoding: base64\r\n\r\n${'QUJD'.repeat(700_000)}\r\n--${b}--\r\n`);
  assert.equal(g.file.words, 'Here they are');
});
test('an email that neither the mailbox nor the site took goes back to the sender', async () => {
  assert.equal((await send(letter(), Array(9).fill(500), true)).rejected, 1);
  const g = await send(letter(), [], true);
  assert.equal(g.rejected, 0); assert.ok(g.file);
});
