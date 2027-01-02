#!/usr/bin/env node
// REQ-038: docs/hub-coverage.md says, for every admin and staff page of every business, what the hub does with it and why.
// The whole document is made from the code: the pages, the door reads each page uses, and the reads the business lets the
// hub call (app.hub_door_allow in its migrations). So it cannot say something the code does not do.
//   node scripts/hub-coverage.mjs [--repos DIR]           fails when the document is not what the code says
//   node scripts/hub-coverage.mjs [--repos DIR] --write   writes it
//   node scripts/hub-coverage.mjs --doc                   checks the document alone (CI, where the brands are not checked out)
// DIR holds one checkout of each brand repo at origin/main (default: beside this repository).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const doc = join(root, 'docs/hub-coverage.md');
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] ?? null; };
const repos = resolve(arg('--repos') ?? join(root, '..'));
const BRANDS = { 'Almash site': null, Zillions: 'zillions', CleanGuys: 'cleanguys', AdRunners: 'adrunners', TokenRocket: 'tokenrocket.ca', EJAR: 'ajar', Boook: 'boook.ca', 'BuyBack Program': 'buybackprogram.ca' };
const HOW = ['full', 'read', 'deep-link', 'gap'];

// ---- the document alone: every row explained, nothing put off, the counts are the rows
function check(text) {
  const bad = [], n = {};
  for (const l of text.split('\n')) {
    const c = l.split(' | ');
    if (c.length !== 6 || !/^`\//.test(c[1])) continue;
    const brand = c[0].slice(2), how = c[3], why = c[5].replace(/ ?\|$/, '').trim();
    (n[brand] ??= Object.fromEntries(HOW.map((h) => [h, 0])))[how] += 1;
    if (!HOW.includes(how)) bad.push(`${brand} ${c[1]}: "${how}" is not one of ${HOW.join(', ')}`);
    if (how !== 'full' && !why) bad.push(`${brand} ${c[1]}: no reason`);
    if (/\byet\b/i.test(why)) bad.push(`${brand} ${c[1]}: "yet" is not a reason`);
  }
  for (const b of Object.keys(BRANDS)) {
    const t = n[b] && Object.values(n[b]).reduce((x, y) => x + y, 0);
    if (!t || !text.includes(`| ${b} | ${HOW.map((h) => n[b][h]).join(' | ')} | ${t} |`)) bad.push(`${b}: the count is not its rows`);
  }
  return bad;
}
if (process.argv.includes('--doc')) {
  const bad = check(readFileSync(doc, 'utf8'));
  for (const x of bad) console.log(x);
  console.log(bad.length ? 'hub coverage: the document needs node scripts/hub-coverage.mjs --write' : 'hub coverage: every row is explained');
  process.exit(bad.length ? 1 : 0);
}

// what the hub's Business admin lists and opens (the same file the console uses)
const { listReads, recordRead } = await import('../hub/src/lib/ui/records.ts');
const { areaLabel } = await import('../hub/src/lib/ui/areas.ts');

// ---- what a business has: its pages with the door reads they use, the catalogue for the hub, and its approval queue
const walk = (dir, segs = []) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return walk(p, /^[(@]/.test(n) ? segs : [...segs, n]);
  return n === 'page.tsx' && (segs[0] === 'staff' || segs[0] === 'admin') ? [[`/${segs.join('/')}`, p]] : [];
});
function readsOf(src, file) {
  const own = (f) => [...readFileSync(f, 'utf8').matchAll(/['"]((?:staff|ops|admin)_read)['"],\s*['"](\w+)['"]/g)].map((m) => ({ call: m[1], name: m[2] }));
  const found = own(file);
  // a page that only shows a feature: the reads are in the feature it imports
  if (!found.length) for (const m of readFileSync(file, 'utf8').matchAll(/from ['"]([^'"]*features[^'"]*)['"]/g)) {
    const base = m[1].startsWith('@/') ? join(src, m[1].slice(2)) : resolve(dirname(file), m[1]);
    const f = ['.tsx', '.ts', '/index.tsx', '/index.ts'].map((e) => base + e).find(existsSync);
    if (f) found.push(...own(f));
  }
  return [...new Map(found.map((r) => [`${r.call}:${r.name}`, r])).values()];
}
function catalog(repo) {
  const rows = new Map(), kinds = new Set(), dir = join(repo, 'db/migrations');
  for (const f of readdirSync(dir).sort()) {
    const sql = readFileSync(join(dir, f), 'utf8');
    for (const s of sql.matchAll(/insert into app\.hub_door_allow[\s\S]*?;/g)) {
      for (const m of s[0].matchAll(/\('(\w+_(?:read|do))',\s*'(\w+)',\s*'(\w+)',\s*'((?:[^']|'')*)',\s*(?:'([^']*)')?/g)) rows.set(`${m[1]}:${m[2]}`, { call: m[1], name: m[2], area: m[3], label: m[4].replace(/''/g, "'"), path: m[5] ?? '' });
    }
    if (/internal_approvals/.test(sql)) for (const m of sql.matchAll(/'kind', '(\w+)'/g)) kinds.add(m[1]);
  }
  return { rows: [...rows.values()], kinds };
}

// ---- what the hub does with a page. The first rule that fits; a page that fits none fails the run.
const ADMIN = 'Opens the business page with SSO (one click from Business admin)';
const deep = (why) => ({ how: 'deep-link', where: ADMIN, why });
// done in the hub itself
const FULL = [
  [/^\/(staff|admin)\/(leads|enquiries)(\/|$)/, 'Leads', 'Leads: every business, assign, status, note (live, 30 s cache)'],
  [/\/(visitors|live-map)$/, 'Visitors', 'Visitors: one live map of every business, coloured and filtered by business'],
  [/\/social$/, 'Approvals', 'Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe'],
  [/\/staff\/approvals$/, 'Approvals', 'Inbox, Approvals: one queue; what moves money is listed there and decided in the business (D7)'],
  [/\/accounting$|\/financials$/, 'Money', 'Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down'],
  [/\/(todos|tasks)$/, 'To dos, alerts, activity', 'To dos: every business, close, take, give, snooze, one or many'],
  [/\/staff\/alerts$/, 'To dos, alerts, activity', 'Alerts and Inbox: every business, newest first, each opens its row'],
  [/\/activity$/, 'To dos, alerts, activity', 'Activity: every business in one list'],
  [/\/(staff-access|team|agreement)$|^\/admin\/staff$/, 'People', 'Staff, memberships and onboarding live in the hub (one sign-in, roles per business)'],
  [/\/careers$/, 'People', 'Hiring: roles, applicants, decisions in the inbox']
];
// belongs in the business whatever its door offers
const OWN = [
  [/\/(academy|academy-setup|deck)(\/|$)|^\/staff\/guides?$/, 'Training', "training for that business's own staff: each person's progress and the guides belong to the pages they explain"],
  [/\/lens$/, 'Running the business', "replays and heat maps drawn over that site's own pages, from its own recordings"],
  [/\/self-healing$/, 'Running the business', 'what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub'],
  [/\/agents$/, 'Running the business', "the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line"],
  [/\/(no-access|my-page|account|daily|notifications|connect|break-glass|bug)$/, 'One person', "one person's own page (their settings, their day, their sign-in or a form they send), not admin work"],
  [/\/(documents|to-sign|company-documents)(\/|$)/, 'People', 'papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub'],
  [/\/new$/, 'Orders and work', "a form that makes a new record with the business's own prices and checks (D7)"],
  [/\/test\/\[device\]$/, 'Orders and work', 'the bench test of one device, done with the device in hand']
];
// shown in the hub from the business's own feeds, not from a door read
const FEED = [
  [/\/bug-reports(\/|$)/, 'Running the business', 'Inbox: each new report, as an approval or a To do', 'the pictures, the browser log and the answer stay with the report in the business'],
  [/\/unanswered$/, 'Messages', 'People waiting: everyone who waits for an answer, longest first, from every business', 'the answer is written in the business, where the whole conversation is'],
  [/^\/staff\/(chat|messages|inbox)$/, 'Messages', 'People waiting: every chat and message nobody answered in time, one tap from its conversation', 'writing to a customer happens in the business (D7); the shared line and its texts are full in the hub'],
  [/\/payouts$/, 'Money', 'To dos: one for each payout to approve or to pay by hand; Earnings for the totals', 'moves money: decided in the business (D7)'],
  [/^\/admin\/(jobs|quotes)$|^\/staff\/requests$/, 'Orders and work', 'Orders: every business, live; new requests also in People waiting', "creating and changing one runs the business's own pricing and messages (D7)"],
  [/\/(customers|accounts|listers)$/, 'Customers', 'Customers: the directory across businesses, consent shown read only', 'edits to a record stay in the business (its own forms and rules)']
];
// the business's own forms and tools, used there
const FORMS = [
  [/\[[a-z]+\](\/|$)/, 'One record', 'the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there'],
  [/\/(reconciliation|invoices|bills|market-prices|gift-cards|referrals|referral-partners|money|fees)$/, 'Money', 'moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do'],
  [/\/(settings|services|categories|lister-fields|rental-terms|game|promos|greetings|pages|notes|item-pages|page-refresh|staff-pages|pricing|supplier-prices|reply-channels|sites|fleets|replies|scripts|emails|case-studies|renders)$/, 'Running the business', "a form with the business's own checks and wording, changed now and then, not daily work across businesses"],
  [/\/(crew-plan|routes|runs|print|partners|supplies|records|client-reports|results|onboarding)$/, 'Orders and work', 'a work board of one trade, used in the business by the people who do that work'],
  [/\/search$/, 'Running the business', "searches inside this one business: the hub's Search covers every business"],
  [/\/work-chats$/, 'One person', "links to the business's own staff groups: each person joins once"],
  [/\/availability$/, 'Orders and work', 'a question with two dates, asked while a customer waits'],
  [/^\/(staff|admin)$/, 'Running the business', "the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money"],
  [/\/investors$/, 'Money', 'private money records of that company: they never leave it']
];
// lists an Admin reads every day: when the business does not let the hub read one, that is a gap, with the line that closes it
const DAILY = [
  [/\/reviews$/, 'Content', 'a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub'],
  [/\/incidents$/, 'Orders and work', 'each new incident arrives as an alert or a To do; the list of open ones is not in the hub'],
  [/\/data-checks$/, 'Orders and work', 'the site asks the customers by itself; who still owes an answer is not in the hub'],
  [/\/check-?ins$/, 'Orders and work', 'a late visit arrives as a To do or an alert where the business makes one'],
  [/\/(live|now)$/, 'Visitors', 'who is on the site is on the Visitors map; the rest of this page is not in the hub'],
  [/\/(kpis|reports)$/, 'Running the business', 'Reports and The week hold the counts every business sends; its own targets and sources are not in the hub'],
  [/\/(seo|search-console)$/, 'Content', 'Growth holds the listings and links; the search figures are not in the hub'],
  [/\/listings$/, 'Content', 'a listing to check is in the Inbox; the whole list is not in the hub'],
  [/\/distributors$/, 'People', 'a new distributor arrives as a To do; the whole list is not in the hub'],
  [/\/tips$/, 'Money', 'a tip that waits for a name arrives as a To do; what each person is owed is not in the hub'],
  [/\/audit$/, 'Audit', 'Activity shows what people did and Audit what was done from the hub; the whole log of the business is not in the hub'],
  [/\/(health|logs)$/, 'Running the business', 'Businesses checks that the site is up and its schema is right; the rest of this page is not in the hub']
];
const WHY = {
  money: 'moves money or changes a price: decided in the business (D7)', work: "creating and changing one runs the business's own pricing and messages (D7)",
  customers: 'edits to a record stay in the business (its own forms and rules)', inbox: 'writing to a customer happens in the business (D7)',
  approvals: 'the document is opened and decided in the business, where it is kept', content: 'publishing and editing happen in the business, with its own checks',
  people: 'pay and team records are changed in the business', running: 'changes are made in the business, with its own checks',
  visitors: 'read only by nature', leads: 'the lead itself is full in the hub, under Leads'
};
const HELPER = /^(crews|staff|greetings|whoami)$/; // a picker on the page, not what the page shows
const first = (rules, page) => rules.find(([re]) => re.test(page));

function place(brand, page, reads, cat) {
  let r = first(FULL, page);
  if (r) return { area: r[1], how: 'full', where: r[2], why: '' };
  if (/\/reviews$/.test(page) && (cat.kinds.has('review') || cat.kinds.has('review_reply'))) return { area: 'Content', how: 'full', where: 'Inbox, Approvals: reply to or hide a review, publish or hide (where the business moderates)', why: '' };
  if ((r = first(OWN, page))) return { area: r[1], ...deep(r[2]) };
  const lists = listReads(cat.rows), records = lists.map((l) => recordRead(cat.rows, l.name)).filter(Boolean);
  // a read answers this page when the page uses it, or when the business names this page as the read's own
  const offered = (/\[/.test(page) ? records : lists).filter((c) => reads.some((x) => x.call === c.call && x.name === c.name)
    || (c.path.split('/').length > 2 && page === (/\[/.test(page) ? `${c.path}/[id]` : c.path)));
  if (offered.length) {
    const areas = [...new Set(offered.map((o) => areaLabel(o.area)))];
    return { area: areas[0], how: 'read', where: `Business admin, ${areas.join(' and ')}: ${offered.map((o) => o.label).join(', ')}${/\[/.test(page) ? ' (Details on its row in the list)' : ''}`, why: WHY[offered[0].area] };
  }
  if ((r = first(FEED, page))) return { area: r[1], how: 'read', where: r[2], why: r[3] };
  if ((r = first(FORMS, page))) return { area: r[1], ...deep(r[2]) };
  if ((r = first(DAILY, page)) && reads.length) return { area: r[1], how: 'gap', where: ADMIN, why: `${r[2]}. To close it: one migration in almashdev/${BRANDS[brand] ?? 'almash (site)'} adds ${reads.filter((x) => !HELPER.test(x.name)).map((x) => `${x.call} ${x.name}`).join(', ')} to app.hub_door_allow; Business admin then lists it by itself` };
  return null;
}

const rows = [], lost = [], queue = [];
for (const [brand, name] of Object.entries(BRANDS)) {
  const repo = name ? join(repos, name) : join(root, 'site'), app = join(repo, 'src/app');
  if (!existsSync(app)) { console.error(`hub coverage: ${app} is not checked out`); process.exit(2); }
  const cat = catalog(repo), pages = new Map();
  queue.push([brand, [...cat.kinds].sort().map((k) => k.replace(/_/g, ' ')).join(', ')]);
  for (const [p, f] of walk(app)) pages.set(p, [...(pages.get(p) ?? []), ...readsOf(join(repo, 'src'), f)]);
  for (const [p, reads] of [...pages].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const x = place(brand, p, reads, cat);
    if (x) rows.push({ brand, page: p, ...x }); else lost.push(`${brand} ${p} (reads: ${reads.map((r) => r.name).join(', ') || 'none'})`);
  }
}
if (lost.length) { for (const l of lost) console.log(`no rule says what the hub does with ${l}`); console.log('hub coverage: add a rule in scripts/hub-coverage.mjs'); process.exit(1); }

const count = (list) => { const n = HOW.map((h) => list.filter((r) => r.how === h).length); return [...n, list.length]; };
const gaps = rows.filter((r) => r.how === 'gap');
const text = `# Hub coverage: every business admin function and what the hub does with it

Made by \`node scripts/hub-coverage.mjs --write\` from the code of every business: its admin and staff pages, the door reads
each page uses and the reads it lets the hub call. Change the rules in the script, never this file by hand.
PiggyBank and CarmaCars are out of scope (hub spec section 0).

- **full**: done in the hub (read and act), with that business's own rules deciding.
- **read**: shown in the hub as the signed-in person; changes open the business page in one click (SSO, no second sign-in).
- **deep-link**: belongs in the business; the reason is given.
- **gap**: an Admin reads it daily and the hub cannot show it. The reason names what is missing and what closes it.

## Counts

| Business | Full | Read | Deep-link | Gap | Pages |
|---|---|---|---|---|---|
${Object.keys(BRANDS).map((b) => `| ${b} | ${count(rows.filter((r) => r.brand === b)).join(' | ')} |`).join('\n')}
| **All** | ${count(rows).map((n) => `**${n}**`).join(' | ')} |

Hub-wide (every business at once): one sign-in; Inbox (approvals, To dos and alerts in one list); People waiting; Earnings; Leads; Orders; Visitors; Customers directory; Phone; Hiring and onboarding; Staff and memberships; Reports and The week; Audit; Business admin console; one digest email and one phone alert per person.

## The approval queue

What each business puts in the Inbox for a decision. Anything else that needs a person arrives as a To do or an alert.

| Business | Kinds |
|---|---|
${queue.map(([b, k]) => `| ${b} | ${k} |`).join('\n')}

## Gaps

${gaps.length ? gaps.map((g) => `- ${g.brand} \`${g.page}\`: ${g.why}.`).join('\n') : 'None.'}

## Matrix

| Business | Admin page | Area | Hub | Where in the hub | Why not full |
|---|---|---|---|---|---|
${rows.map((r) => `| ${r.brand} | \`${r.page}\` | ${r.area} | ${r.how} | ${r.where} | ${r.why} |`).join('\n')}
`;
const bad = check(text);
if (bad.length) { for (const x of bad) console.log(x); process.exit(1); }
if (process.argv.includes('--write')) { writeFileSync(doc, text); console.log(`hub coverage: ${rows.length} pages written, ${gaps.length} gaps`); }
else if (readFileSync(doc, 'utf8') !== text) { console.log('hub coverage: the document is not what the code says. Run node scripts/hub-coverage.mjs --write'); process.exit(1); }
else console.log(`hub coverage: every page listed (${rows.length}), ${gaps.length} gaps`);
