#!/usr/bin/env node
// Mail authentication check (kit 0.40.0, REQ-103; from CarmaCars REQ-1142). Our sending domain must pass SPF (SES) and
// publish DMARC, or Apple's Hide My Email relay and others drop our mail.
//   almash-check-mail-auth <domain> [--mail-from <host>] [dkim-selector ...]   (SES DKIM selectors are in the SES console; each is <token>._domainkey)
// --mail-from (kit 0.50.0, REQ-112): the custom MAIL FROM host SES sends with (mail.<domain>). Receivers check SPF on that host, so it is looked up there.
import { resolveTxt, resolveCname } from 'node:dns/promises';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

/** The problems found for a domain; empty when SPF, DMARC and every named DKIM selector are in place. `dns` is a stand-in in tests. */
export async function mailAuthProblems(domain, selectors = [], dns = { resolveTxt, resolveCname }, mailFrom = domain) {
  const txt = async (n) => (await dns.resolveTxt(n).catch(() => [])).map((a) => a.join(''));
  const bad = [];
  const spf = (await txt(mailFrom)).find((t) => t.startsWith('v=spf1'));
  if (!spf) bad.push(`no SPF record on ${mailFrom}`);
  else if (!spf.includes('include:amazonses.com')) bad.push(`SPF on ${mailFrom} lacks include:amazonses.com: ${spf}`);
  if (!(await txt(`_dmarc.${domain}`)).some((t) => t.startsWith('v=DMARC1'))) bad.push(`no DMARC record on _dmarc.${domain}`);
  for (const s of selectors) if (!(await dns.resolveCname(`${s}._domainkey.${domain}`).catch(() => [])).length) bad.push(`no DKIM CNAME for ${s}._domainkey.${domain}`);
  return bad;
}

/** The command line: { domain, mailFrom, selectors }, or null when it is not one. Exported for the unit test. */
export function mailAuthArgs(argv) {
  const rest = [...argv];
  const i = rest.indexOf('--mail-from');
  const mailFrom = i < 0 ? undefined : rest.splice(i, 2)[1];
  const host = (h) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(h ?? '');
  const [domain, ...selectors] = rest;
  if (!host(domain) || (i >= 0 && !host(mailFrom)) || selectors.some((s) => s.startsWith('-'))) return null;
  return { domain, mailFrom, selectors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const args = mailAuthArgs(process.argv.slice(2));
  if (!args) { console.error('usage: almash-check-mail-auth <domain> [--mail-from <host>] [dkim-selector ...]'); process.exit(2); }
  const { domain, mailFrom, selectors } = args;
  const bad = await mailAuthProblems(domain, selectors, undefined, mailFrom);
  if (!selectors.length) console.log('DKIM not checked: pass the SES selectors as arguments.');
  if (bad.length) { console.error(bad.map((b) => 'FAIL ' + b).join('\n')); process.exit(1); }
  console.log(`OK mail auth for ${domain}`);
}
