import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPLE_RELAY_NOTE, APPLE_RELAY_WORDS, isAppleRelay } from './apple-relay.ts';
// @ts-expect-error plain .mjs tool with no types
import { mailAuthProblems } from '../../bin/check-mail-auth.mjs';

test('the notice names Hide My Email and the matcher ignores other addresses', () => {
  assert.match(APPLE_RELAY_NOTE, /Hide My Email/);
  assert.match(APPLE_RELAY_WORDS, /Hide My Email/);
  assert.equal(isAppleRelay(' abc@privaterelay.appleid.com '), true);
  assert.equal(isAppleRelay('ABC@PrivateRelay.AppleID.com'), true);
  assert.equal(isAppleRelay('a@icloud.com'), false);
  assert.equal(isAppleRelay('privaterelay.appleid.com@example.test'), false);
});

const dnsOf = (txt: Record<string, string[]>, cname: Record<string, string[]> = {}) => ({
  resolveTxt: async (n: string) => (txt[n] ?? []).map((t) => [t]),
  resolveCname: async (n: string) => { if (!cname[n]) throw new Error('ENODATA'); return cname[n]; }
});

test('mail auth: SPF with SES, DMARC and each DKIM selector must exist', async () => {
  const ok = dnsOf({ 'example.test': ['v=spf1 include:amazonses.com ~all'], '_dmarc.example.test': ['v=DMARC1; p=none'] }, { 'abc._domainkey.example.test': ['abc.dkim.amazonses.com'] });
  assert.deepEqual(await mailAuthProblems('example.test', ['abc'], ok), []);
  assert.deepEqual(await mailAuthProblems('example.test', [], dnsOf({})), ['no SPF record on example.test', 'no DMARC record on _dmarc.example.test']);
  const noSes = dnsOf({ 'example.test': ['v=spf1 -all'], '_dmarc.example.test': ['v=DMARC1; p=none'] });
  assert.match((await mailAuthProblems('example.test', ['abc'], noSes)).join('|'), /lacks include:amazonses\.com.*no DKIM CNAME for abc/);
});

// REQ-131: a mistyped email says what is wrong.
import { emailHint } from './email-hint.ts';
test('REQ-131: the email hint names the mistake and passes a good address', () => {
  assert.equal(emailHint('alex@gmailcom'), 'Missing a dot after the @');
  assert.equal(emailHint('alex.example.test'), 'Missing the @');
  assert.equal(emailHint('alex@example.test'), null);
});
