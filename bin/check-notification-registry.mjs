#!/usr/bin/env node
// almash-check-notification-registry (REQ-030): fails the build when an email the business can send has no row in its
// notification registry (docs/notifications/registry.md, first column `code`). Run from the business's root in CI.
//
//   npx almash-check-notification-registry [--registry docs/notifications/registry.md] [--catalogue <file>]... [--ignore a,b]
//
// The codes come from the email catalogue: a JSON file (every object with a "code" and one of to, audience, category,
// when, trigger or subject) or a TypeScript map (keys at two spaces of indent whose value is an object or a function, as
// `  client_quote_ready: {` or `  proposal_ready: (d, c) =>`). With no --catalogue it reads the usual places:
// emails/catalogue.json, src/emails/catalogue.ts, src/emails/templates.ts, src/emails/r2-templates.ts, emails/templates.ts.
// It also fails on an email that nothing sends (REQ-150, bin/emails-raised.mjs): a template and a registry row are not enough,
// a database function or a server file has to raise it. One sent from elsewhere goes in docs/notifications/not-raised.json
// with the reason.
// And on an alert that opens nothing, or a date written the machine's way (REQ-156, bin/alert-links.mjs).
// --ignore names keys of a TypeScript map that are not email codes. A registry row with no template only warns (the kit's
// investor emails are listed but live in the kit).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { check as alertLinks } from './alert-links.mjs';
import { notRaised } from './emails-raised.mjs';

const DEFAULTS = ['emails/catalogue.json', 'src/emails/catalogue.ts', 'src/emails/templates.ts', 'src/emails/r2-templates.ts', 'emails/templates.ts'];
const CODE = /^[a-z][a-z0-9_]{2,80}$/;
const MARKS = ['to', 'audience', 'category', 'when', 'trigger', 'subject'];
// Emails the kit itself sends (investor portal): listed in each registry, built in the kit, so never a note.
const KIT_CODES = new Set(['investor_sign_in', 'investor_invite', 'investor_document_updated']);

export function codesFromJson(text) {
  const out = new Set();
  const walk = (v) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    if (typeof v.code === 'string' && CODE.test(v.code) && MARKS.some((k) => k in v)) out.add(v.code);
    Object.values(v).forEach(walk);
  };
  walk(JSON.parse(text));
  return out;
}

export function codesFromTs(text) {
  const out = new Set();
  for (const m of text.matchAll(/^ {2}([a-z][a-z0-9_]{2,80}): *(?:\{|\(|async\b|[a-zA-Z]+\()/gm)) out.add(m[1]);
  return out;
}

export function registryCodes(text) {
  return new Set([...text.matchAll(/^\| *`([a-z][a-z0-9_]+)` *\|/gm)].map((m) => m[1]));
}

export function check({ root = process.cwd(), registry = 'docs/notifications/registry.md', catalogues = [], ignore = [] } = {}) {
  const reg = resolve(root, registry);
  if (!existsSync(reg)) return { ok: false, errors: [`${registry} is missing: every Almash repo keeps its notification registry there (REQ-030).`], warnings: [], codes: 0 };
  const files = (catalogues.length ? catalogues : DEFAULTS.filter((f) => existsSync(resolve(root, f))));
  if (!files.length) return { ok: false, errors: ['No email catalogue found: pass --catalogue <file>.'], warnings: [], codes: 0 };
  const codes = new Set();
  for (const f of files) {
    const p = resolve(root, f);
    if (!existsSync(p)) return { ok: false, errors: [`${f} was not found.`], warnings: [], codes: 0 };
    const text = readFileSync(p, 'utf8');
    for (const c of (f.endsWith('.json') ? codesFromJson(text) : codesFromTs(text))) if (!ignore.includes(c)) codes.add(c);
  }
  const rows = registryCodes(readFileSync(reg, 'utf8'));
  const missing = [...codes].filter((c) => !rows.has(c)).sort();
  const extra = [...rows].filter((c) => !codes.has(c) && !KIT_CODES.has(c)).sort();
  const sent = notRaised(root, codes);
  const errors = [
    ...missing.map((c) => `${c}: in the email catalogue but not in ${registry}. Add its row (code, who gets it, category, moment).`),
    ...sent.dead.map((c) => `${c}: has a template but nothing sends it, so nobody ever gets it. Raise it in a database function or a server file, or take the template out.`),
    ...sent.noReason.map((c) => `${c}: docs/notifications/not-raised.json needs the reason in words (15 characters or more).`),
    ...sent.stale.map((c) => `${c}: is sent now (or is gone): take it out of docs/notifications/not-raised.json.`),
    ...alertLinks(root).errors,
  ];
  return {
    ok: errors.length === 0,
    errors,
    warnings: extra.map((c) => `${c}: in ${registry} but in no catalogue file read here.`),
    codes: codes.size,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('almash-check-notification-registry')) {
  const args = process.argv.slice(2);
  const opt = { catalogues: [], ignore: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--registry') opt.registry = args[++i];
    else if (a === '--catalogue') opt.catalogues.push(args[++i]);
    else if (a === '--ignore') opt.ignore.push(...String(args[++i] ?? '').split(',').filter(Boolean));
    else if (a === '--root') opt.root = args[++i];
    else { console.error(`Unknown option ${a}`); process.exit(2); }
  }
  const r = check(opt);
  for (const w of r.warnings) console.warn(`note: ${w}`);
  for (const e of r.errors) console.error(`FAIL ${e}`);
  console.log(r.ok ? `notification registry: ${r.codes} email codes, every one listed and sent.` : `notification registry: ${r.errors.length} problems.`);
  process.exit(r.ok ? 0 : 1);
}
