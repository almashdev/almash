import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore a plain .mjs bin
import { mailAuthArgs, mailAuthProblems } from '../../bin/check-mail-auth.mjs';

const dns = (txt: Record<string, string>) => ({
  resolveTxt: async (n: string) => { if (!txt[n]) throw new Error('ENOTFOUND'); return [[txt[n]]]; },
  resolveCname: async () => ['x.dkim.amazonses.com'],
}) as never;
const spf = 'v=spf1 include:amazonses.com ~all', dmarc = 'v=DMARC1; p=none';

test('with a MAIL FROM host SPF is looked up there, DMARC and DKIM on the domain (REQ-112)', async () => {
  const good = dns({ 'mail.a.test': spf, '_dmarc.a.test': dmarc });
  assert.deepEqual(await mailAuthProblems('a.test', ['k1'], good, 'mail.a.test'), []);
  assert.deepEqual(await mailAuthProblems('a.test', ['k1'], good), ['no SPF record on a.test']);
  assert.deepEqual(await mailAuthProblems('a.test', [], dns({ 'a.test': spf, '_dmarc.mail.a.test': dmarc }), 'mail.a.test'), ['no SPF record on mail.a.test', 'no DMARC record on _dmarc.a.test']);
});

test('the option is read in any place, and a wrong command line is refused', () => {
  const want = { domain: 'a.test', mailFrom: 'mail.a.test', selectors: ['k1', 'k2'] };
  assert.deepEqual(mailAuthArgs(['a.test', '--mail-from', 'mail.a.test', 'k1', 'k2']), want);
  assert.deepEqual(mailAuthArgs(['--mail-from', 'mail.a.test', 'a.test', 'k1', 'k2']), want);
  assert.deepEqual(mailAuthArgs(['a.test', 'k1']), { domain: 'a.test', mailFrom: undefined, selectors: ['k1'] });
  for (const bad of [[], ['a.test', '--mail-from'], ['a.test', '--mailfrom', 'x'], ['--mail-from', 'mail.a.test']]) assert.equal(mailAuthArgs(bad), null);
});
