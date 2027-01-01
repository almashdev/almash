#!/usr/bin/env node
// REQ-150: nothing CarmaCars builds gets forgotten in the other businesses. docs/almash-port/carry-over.json is the one
// list: every CarmaCars requirement ("REQ-12"), email ("email:code") and timed job ("job:name") belongs to one feature, or to
// a group of things that fit nowhere else, and every feature says for each business where it is ("file" and "has", words
// that stand in that file), what is still missing ("open"), which switch is off ("off") or why it does not fit ("no").
//
//   node scripts/check-carry-over.mjs                                          the list itself (runs in CI)
//   node scripts/check-carry-over.mjs --source <carmacars> --repos <folder> --live   everything (runs every day)
//   node scripts/check-carry-over.mjs --open [business]                        what is still missing, most important first
//
// The daily run (.github/workflows/carry-over.yml) fails and lists it in one GitHub issue when CarmaCars has something new
// that nobody sorted, when a proof is gone from a business's code, or when a business's code is merged but not live.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const BUSINESSES = {
  ajar: { repo: 'ajar', live: 'https://ajar.rent' },
  boook: { repo: 'boook.ca', live: 'https://boook.ca' },
  zillions: { repo: 'zillions', live: 'https://zillions.ink' },
  cleanguys: { repo: 'cleanguys', live: 'https://cleanguys.ca' },
  adrunners: { repo: 'adrunners', live: 'https://adrunners.ca' },
  tokenrocket: { repo: 'tokenrocket.ca', live: 'https://tokenrocket.ca' },
  // no domain or server yet: merged is as far as it goes
  buyback: { repo: 'buybackprogram.ca' },
  piggybank: { repo: 'piggybank' },
};
const PLACES = [...Object.keys(BUSINESSES), 'hub'];
const KEY = /^(REQ-\d+|email:[a-z0-9_]+|job:[a-z0-9_:.-]+)$/i;
const DAYS_TO_LIVE = 2;

/** Is the list whole: every key once, every business answered, every answer a full one? */
export function checkList(list) {
  const errors = [];
  const seen = new Map();
  const take = (k, where) => {
    if (!KEY.test(k)) errors.push(`${where}: "${k}" is not REQ-n, email:code or job:name.`);
    if (seen.has(k)) errors.push(`${k} is in "${seen.get(k)}" and in "${where}": once is enough.`);
    seen.set(k, where);
  };
  const ids = new Set();
  for (const f of list.features) {
    if (!f.id || ids.has(f.id)) errors.push(`feature id "${f.id}" is missing or used twice.`);
    ids.add(f.id);
    if (!f.title || ![1, 2, 3].includes(f.priority)) errors.push(`${f.id}: needs a title and a priority 1 to 3.`);
    (f.from ?? []).forEach((k) => take(k, f.id));
    const hubOnly = Object.keys(f.in ?? {}).join() === 'hub';
    for (const b of Object.keys(f.in ?? {})) if (!PLACES.includes(b)) errors.push(`${f.id}: "${b}" is not a business.`);
    if (!f.thread && !hubOnly) for (const b of Object.keys(BUSINESSES)) if (!f.in?.[b]) errors.push(`${f.id}: says nothing about ${b}.`);
    for (const [b, e] of Object.entries(f.in ?? {})) {
      const proof = Boolean(e.file && e.has);
      if (Boolean(e.file) !== Boolean(e.has)) errors.push(`${f.id}, ${b}: "file" and "has" go together.`);
      if (!proof && !e.open && !e.off && !e.no) errors.push(`${f.id}, ${b}: needs a proof, or what is open, off or why not.`);
      for (const w of ['open', 'off', 'no']) if (e[w] !== undefined && String(e[w]).trim().length < 15) errors.push(`${f.id}, ${b}: "${w}" needs the reason in words.`);
      if (e.no && (proof || e.open || e.off)) errors.push(`${f.id}, ${b}: "no" stands alone.`);
    }
  }
  for (const g of list.none) { if (!g.why) errors.push('a group under "none" has no reason.'); g.from.forEach((k) => take(k, g.why)); }
  return { errors, keys: new Set(seen.keys()) };
}

/** Everything CarmaCars has: done requirements, the emails it sends and its timed jobs. */
export async function sourceKeys(dir) {
  const keys = new Map();
  const reqs = JSON.parse(readFileSync(join(dir, 'docs/owner/requirements.json'), 'utf8'));
  const rows = Array.isArray(reqs) ? reqs : reqs.requirements ?? reqs.items;
  if (!rows?.length) throw new Error('docs/owner/requirements.json could not be read.');
  for (const r of rows) if (/^(done|live)/i.test(r.status ?? '')) keys.set(r.id, String(r.title ?? '').slice(0, 140));
  const mails = join(dir, 'emails/src/emails');
  let n = 0;
  for (const f of readdirSync(mails).filter((x) => x.endsWith('.mjs'))) {
    const text = readFileSync(join(mails, f), 'utf8');
    for (const m of text.matchAll(/\bcode:\s*['"]([a-z][a-z0-9_]+)['"]/g)) { keys.set(`email:${m[1]}`, `email in ${f}`); n += 1; }
  }
  if (!n) throw new Error('no email code found in emails/src/emails.');
  const jobs = jobNames(dir);
  if (!jobs.length) throw new Error('no timed job found.');
  for (const j of jobs) keys.set(`job:${j}`, 'timed job');
  return keys;
}

function jobNames(dir) {
  const out = new Set();
  const mig = join(dir, 'supabase/migrations');
  for (const f of readdirSync(mig)) for (const m of readFileSync(join(mig, f), 'utf8').matchAll(/cron\.schedule\(\s*'([a-z0-9_:.-]+)'/gi)) out.add(m[1]);
  // the ones its web server runs itself, each a route
  for (const m of readFileSync(join(dir, 'web/src/lib/platform/cron-plan.ts'), 'utf8').matchAll(/'\/api\/jobs\/([a-z0-9-]+)'/g)) out.add(`web-${m[1]}`);
  return [...out];
}

/** Are the words still in the business's code: in the file named, or moved to another one? */
export function proofState(root, e) {
  const p = join(root, e.file);
  if (existsSync(p) && readFileSync(p, 'utf8').includes(e.has)) return 'here';
  try { execFileSync('git', ['-C', root, 'grep', '-qF', '-e', e.has], { stdio: 'ignore' }); return 'moved'; } catch { return 'gone'; }
}

export function checkProofs(list, root) {
  const errors = [];
  for (const f of list.features) for (const [b, e] of Object.entries(f.in ?? {})) {
    if (!e.file) continue;
    const dir = b === 'hub' ? resolve('.') : join(root, BUSINESSES[b].repo);
    if (!existsSync(dir)) { errors.push(`${b}: its code was not found in ${dir}.`); return errors; }
    if (proofState(dir, e) === 'gone') errors.push(`${b}: "${f.title}" is no longer where the list says (${e.file}). Find it, or write what is open.`);
  }
  return errors;
}

/** Merged but not live: the newest database change is older than two days and the site still answers with an older one. */
async function checkLive(root, now = Date.now()) {
  const errors = [];
  for (const [b, { repo, live }] of Object.entries(BUSINESSES)) {
    if (!live) continue;
    const dir = join(root, repo);
    const files = readdirSync(join(dir, 'db/migrations')).filter((f) => /^\d{4}_/.test(f)).sort();
    let health;
    try { health = await (await fetch(`${live}/api/health`, { signal: AbortSignal.timeout(20_000) })).json(); } catch { errors.push(`${b}: ${live}/api/health did not answer.`); continue; }
    const waiting = files.filter((f) => f.slice(0, 4) > String(health.schema));
    if (!waiting.length) continue;
    const since = Number(execFileSync('git', ['-C', dir, 'log', '-1', '--diff-filter=A', '--format=%ct', '--', `db/migrations/${waiting[0]}`], { encoding: 'utf8' })) * 1000;
    const days = (now - since) / 86_400_000;
    if (!since || days > DAYS_TO_LIVE) errors.push(`${b}: ${waiting.length} database change(s) from ${waiting[0]} on are merged but not live after ${Math.floor(days)} days (live: ${health.schema}).`);
  }
  return errors;
}

export function unsorted(keys, source) {
  return [...source].filter(([k]) => !keys.has(k)).map(([k, what]) => `${k}: new in CarmaCars (${what}). Put it in a feature of docs/almash-port/carry-over.json, or under "none" with the reason.`);
}

async function main(args) {
  const val = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
  const list = JSON.parse(readFileSync('docs/almash-port/carry-over.json', 'utf8'));
  if (args.includes('--open')) {
    const only = val('--open');
    for (const p of [1, 2, 3]) for (const f of list.features.filter((x) => x.priority === p)) for (const [b, e] of Object.entries(f.in)) if (e.open && (!only || only === b)) console.log(`${p} ${b} ${f.id}: ${e.open}`);
    return 0;
  }
  const { errors, keys } = checkList(list);
  if (val('--source')) errors.push(...unsorted(keys, await sourceKeys(val('--source'))));
  if (val('--repos')) errors.push(...checkProofs(list, val('--repos')));
  if (args.includes('--live')) errors.push(...await checkLive(val('--repos')));
  for (const e of errors) console.log(`- ${e}`);
  const open = list.features.flatMap((f) => Object.values(f.in ?? {})).filter((e) => e.open).length;
  console.log(errors.length ? `carry-over: ${errors.length} to sort out.` : `carry-over: ${list.features.length} features, ${keys.size} CarmaCars items sorted, ${open} answers still open.`);
  return errors.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = await main(process.argv.slice(2));
