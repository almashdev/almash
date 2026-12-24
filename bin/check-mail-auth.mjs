#!/usr/bin/env node
// Mail authentication check (kit 0.40.0, REQ-103; from CarmaCars REQ-1142). Our sending domain must pass SPF (SES) and
// publish DMARC, or Apple's Hide My Email relay and others drop our mail.
//   almash-check-mail-auth <domain> [dkim-selector ...]   (SES DKIM selectors are in the SES console; each is <token>._domainkey)
import { resolveTxt, resolveCname } from 'node:dns/promises';
import { fileURLToPath } from 'node:url';

/** The problems found for a domain; empty when SPF, DMARC and every named DKIM selector are in place. `dns` is a stand-in in tests. */
export async function mailAuthProblems(domain, selectors = [], dns = { resolveTxt, resolveCname }) {
  const txt = async (n) => (await dns.resolveTxt(n).catch(() => [])).map((a) => a.join(''));
  const bad = [];
  const spf = (await txt(domain)).find((t) => t.startsWith('v=spf1'));
  if (!spf) bad.push(`no SPF record on ${domain}`);
  else if (!spf.includes('include:amazonses.com')) bad.push(`SPF on ${domain} lacks include:amazonses.com: ${spf}`);
  if (!(await txt(`_dmarc.${domain}`)).some((t) => t.startsWith('v=DMARC1'))) bad.push(`no DMARC record on _dmarc.${domain}`);
  for (const s of selectors) if (!(await dns.resolveCname(`${s}._domainkey.${domain}`).catch(() => [])).length) bad.push(`no DKIM CNAME for ${s}._domainkey.${domain}`);
  return bad;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [domain, ...selectors] = process.argv.slice(2);
  if (!domain) { console.error('usage: almash-check-mail-auth <domain> [dkim-selector ...]'); process.exit(2); }
  const bad = await mailAuthProblems(domain, selectors);
  if (!selectors.length) console.log('DKIM not checked: pass the SES selectors as arguments.');
  if (bad.length) { console.error(bad.map((b) => 'FAIL ' + b).join('\n')); process.exit(1); }
  console.log(`OK mail auth for ${domain}`);
}
