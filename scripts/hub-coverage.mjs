#!/usr/bin/env node
// REQ-038: docs/hub-coverage.md must list every admin and staff page of every business, with what the hub does with it and
// why. Run with the brand repos checked out beside this one:
//   node scripts/hub-coverage.mjs           fails when a page is not listed or a row is not explained
//   node scripts/hub-coverage.mjs --write   adds the missing pages as "deep-link" with a reason, and recounts
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const doc = join(root, 'docs/hub-coverage.md');
const BRANDS = { 'Almash site': join(root, 'site'), Zillions: 'zillions', CleanGuys: 'cleanguys', AdRunners: 'adrunners', TokenRocket: 'tokenrocket.ca', EJAR: 'ajar', Boook: 'boook.ca', 'BuyBack Program': 'buybackprogram.ca' };

const pages = (dir, segs = []) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return pages(p, /^[(@]/.test(n) ? segs : [...segs, n]);
  return n === 'page.tsx' && (segs[0] === 'staff' || segs[0] === 'admin') ? [`/${segs.join('/')}`] : [];
});

const WHY = [
  [/payout|deposit|invoice|reconciliation|money|accounting|referral|disputes|market-prices|wallet/, 'Money', 'moves money or changes a price: decided in the business (hub spec D7); one click opens it with SSO'],
  [/chat|messages|reply-channels|unanswered|inbox/, 'Messages', 'writing to a customer is messaging a customer (D7); the shared line and texts are full in the hub'],
  [/bug-reports/, 'Running the business', "the business's own bug reports, with its pictures and browser logs: opened in the business with SSO"],
  [/./, 'Running the business', 'opens in the business with one click (SSO); the business door has no read for it yet'],
];

const lines = readFileSync(doc, 'utf8').split('\n');
const row = /^\| ([^|]+) \| `([^`]+)` \| [^|]+ \| (full|read|deep-link) \| [^|]+ \| ([^|]*)\|$/;
const listed = new Set(), bad = [];
for (const l of lines) {
  const m = l.match(row);
  if (!m) continue;
  listed.add(`${m[1].trim()} ${m[2]}`);
  if (m[3] !== 'full' && !m[4].trim()) bad.push(`no reason: ${m[1].trim()} ${m[2]}`);
}
const missing = [];
for (const [brand, repo] of Object.entries(BRANDS)) {
  const app = join(resolve(root, '..', repo), 'src/app');
  if (!existsSync(app)) { console.error(`hub coverage: ${app} is not checked out`); process.exit(2); }
  for (const p of [...new Set(pages(app))].sort()) if (!listed.has(`${brand} ${p}`)) missing.push([brand, p]);
}
if (process.argv.includes('--write')) {
  for (const [brand, p] of missing) {
    const [, area, why] = WHY.find(([re]) => re.test(p));
    const last = lines.findLastIndex((l) => l.startsWith(`| ${brand} | \``));
    lines.splice(last + 1, 0, `| ${brand} | \`${p}\` | ${area} | deep-link | Opens the business page with SSO (one click from Business admin) | ${why} |`);
  }
  const total = { full: 0, read: 0, 'deep-link': 0 };
  for (const brand of Object.keys(BRANDS)) {
    const n = { full: 0, read: 0, 'deep-link': 0 };
    for (const l of lines) { const m = l.match(row); if (m && m[1].trim() === brand) n[m[3]] += 1; }
    for (const k of Object.keys(n)) total[k] += n[k];
    const i = lines.findIndex((l) => new RegExp(`^\\| ${brand} \\| \\d`).test(l));
    lines[i] = `| ${brand} | ${n.full} | ${n.read} | ${n['deep-link']} | ${n.full + n.read + n['deep-link']} |`;
  }
  const all = lines.findIndex((l) => l.startsWith('| **All** |'));
  lines[all] = `| **All** | **${total.full}** | **${total.read}** | **${total['deep-link']}** | **${total.full + total.read + total['deep-link']}** |`;
  writeFileSync(doc, lines.join('\n'));
  console.log(`hub coverage: added ${missing.length} pages`);
} else {
  for (const x of [...missing.map(([b, p]) => `not listed: ${b} ${p}`), ...bad]) console.log(x);
  if (missing.length || bad.length) process.exit(1);
  console.log(`hub coverage: every page listed (${listed.size})`);
}
