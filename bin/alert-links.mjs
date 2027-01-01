#!/usr/bin/env node
// almash-alert-links (REQ-156): every address the database puts on an alert, a To do, a phone notice or an email opens a page.
// It reads the functions as they run in the end (emails-raised.mjs, patches applied), takes every quoted path of the site
// ('/staff/leads/' || id, '/account/orders') and looks for its page in src/app. An address with no page, or one that only a
// catch-all page takes, is a tap that goes nowhere, so it fails. Run from the business's root; check-notification-registry.mjs
// (in every business's CI) runs it too. It also fails on a date or time people read written the machine's way: 'Mon DD HH24:MI'
// gives "Jan 02 14:05", the house way 'FMMonth FMDD, FMHH12:MI am' gives "January 2, 2:05 pm".
//
// docs/notifications/links.json, for a path that is no link (a stored key) or that another function completes:
//   { "under": ["/subcontractor"], "ignore": { "/start": "the first word of a Telegram chat, no page" }, "datesAfter": "0227" }
// "under" names the beginning a helper puts before the paths it is given. ('/private' is the kit's own word for a hidden
// token in a recorded address.) "datesAfter": the migration that put the older dates right; every later file is read for them.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { sqlBodies } from './emails-raised.mjs';

const walk = (dir, out = []) => {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
};
const parts = (p) => p.split('/').filter(Boolean);
/** Does a page (/a/[id]) take this address? '*' stands for a part that changes: it never lands on a fixed page. */
export function takes(page, address) {
  const a = parts(page), b = parts(address);
  for (let i = 0; i < a.length; i++) {
    if (/^\[\[?\.\.\./.test(a[i])) return i > 0 && (b.length > i || a[i].startsWith('[['));
    if (b[i] === undefined || !(a[i].startsWith('[') || (b[i] !== '*' && a[i] === b[i]))) return false;
  }
  return a.length === b.length;
}
/** The pages of src/app: groups and slots are no part of the address. */
export function sitePages(root) {
  const app = join(root, 'src/app');
  return walk(app).filter((f) => /[\\/](page|route)\.(tsx?|jsx?)$/.test(f))
    .map((f) => `/${f.slice(app.length + 1).split(/[\\/]/).slice(0, -1).filter((s) => !/^\(.*\)$|^@/.test(s)).join('/')}`);
}
/** Addresses next.config.ts sends on (source: '/staff/chat/:id'), as pages: what it says for every address counts for nothing. */
export function sentOn(root) {
  const file = ['next.config.ts', 'next.config.mjs', 'next.config.js'].map((f) => join(root, f)).find(existsSync);
  const text = file ? readFileSync(file, 'utf8') : '';
  const redirects = text.slice(Math.max(0, text.indexOf('redirects()')));
  return text.includes('redirects()') ? [...redirects.matchAll(/(?:source: |to\()'(\/[a-z][^']*)'/g)].map((m) => m[1].replace(/:[a-z]+(\([^)]*\))?/gi, '[x]')) : [];
}
/** [address, the words around it] of every quoted path. '/a/' || id || '/b' reads as /a/<any>/b. */
export function addresses(sql) {
  const out = new Map();
  const t = sql.replace(/(^|\s)--[^\n]*/g, '$1');
  for (const m of t.matchAll(/'(\/[a-z][A-Za-z0-9/_-]*)([?#][^']*)?'(\s*\|\|)?/g)) {
    const before = t.slice(Math.max(0, m.index - 300), m.index);
    // a pattern to compare with, or a piece of a replacement, is no link
    if (/(~\*?|\blike|<>|\bin\s*\((\s*'[^']*'\s*,)*)\s*$/i.test(before) || /(replace|split_part|starts_with|left)\((?:[^()]|\([^()]*\))*$/i.test(before)) continue;
    // the end of an address that began before it: the beginning was read
    if (/[\w)\]]\s*\|\|\s*$/.test(before) && !/(origin|site|url|host)[\w.']*(\([^()]*\))?\)?\s*\|\|\s*$/i.test(before)) continue;
    let a = m[1];
    if (m[3] && !m[2]) {
      if (!a.endsWith('/')) continue; // '/staff' || v_path: the rest decides
      a += '*';
      const next = /^[^|,;']*\|\|\s*'(\/[a-z][a-z/-]*)?/.exec(t.slice(m.index + m[0].length, m.index + m[0].length + 120));
      if (next?.[1]) a += next[1];
    }
    a = a.replace(/\/$/, '');
    if (!out.has(a)) out.set(a, t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ').trim());
  }
  return out;
}

/** Date formats with a month in letters and a zero in front of the day, or a 24 hour clock. */
export function oddDates(sql) {
  const out = new Map();
  const t = sql.replace(/(^|\s)--[^\n]*/g, '$1');
  for (const m of t.matchAll(/'((?:[^'\n]{0,40}\b)?(?:FM)?(?:Day,? |Dy,? )?(?:FM)?(?:DD )?(?:FM)?(?:Month|Mon)\b[^'\n]{0,40})'/g)) {
    const f = m[1];
    if (/(?<!FM)DD/.test(f) || (/FMDD/.test(f) && /HH24|(?<!FM)HH12/.test(f))) out.set(f, t.slice(Math.max(0, m.index - 60), m.index).replace(/\s+/g, ' ').trim());
  }
  return out;
}

export function check(root = process.cwd(), { sql = ['db/migrations'] } = {}) {
  const listFile = join(root, 'docs/notifications/links.json');
  const list = existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {};
  const ignore = list.ignore ?? {};
  const under = ['', ...(list.under ?? [])];
  const opens = (a) => under.some((u) => pages.some((p) => takes(p, u + a)));
  const pages = [...sitePages(root), ...sentOn(root)];
  if (!pages.length) return { errors: [], links: 0 };
  const files = sql.flatMap((d) => walk(join(root, d))).filter((f) => f.endsWith('.sql') && !/learn_content|guides/.test(f)).sort();
  const found = addresses(sqlBodies(files, { exact: true }));
  const later = files.filter((f) => basename(f).slice(0, 4) > (list.datesAfter ?? '0000'));
  const errors = later.flatMap((f) => [...oddDates(readFileSync(f, 'utf8'))].map(([d, near]) => `${basename(f)}: '${d}' reads as "Jan 02 14:05" (${near}). Write 'FMMonth FMDD' and 'FMHH12:MI am'.`));
  for (const [a, near] of found) {
    if (/^\/(api|media|internal)(\/|$)/.test(a) || opens(a) || ignore[a] || a === '/private') continue;
    errors.push(`${a}: the database links to it and no page takes it, so a tap goes nowhere (${near}). Link to the page it is about, or give the reason in docs/notifications/links.json.`);
  }
  for (const [a, why] of Object.entries(ignore)) {
    if (String(why).trim().length < 15) errors.push(`${a}: docs/notifications/links.json needs the reason in words (15 characters or more).`);
    else if (!found.has(a) || opens(a)) errors.push(`${a}: is not in use now, or has a page: take it out of docs/notifications/links.json.`);
  }
  return { errors, links: found.size };
}

if (process.argv[1]?.endsWith('alert-links.mjs') || process.argv[1]?.endsWith('almash-alert-links')) {
  const r = check();
  for (const e of r.errors) console.error(`  ${e}`);
  console.log(r.errors.length ? `alert links: ${r.errors.length} problems in ${r.links} addresses and the dates` : `alert links: all ${r.links} addresses open a page`);
  process.exit(r.errors.length ? 1 : 0);
}
