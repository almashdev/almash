#!/usr/bin/env node
// almash-notification-map (REQ-120): what each event of the business shows on a phone, and that a tap opens a screen. It checks
// docs/notifications/map.json against the notification registry (every code there has a row here) and against the app's own
// links (parity.json: every page of the site and the app's screen for it). Run from the business's root in CI.
//
//   npx almash-notification-map [--map docs/notifications/map.json] [--registry docs/notifications/registry.md] [--app apps/<brand>-native]
//   npx almash-notification-map --init          writes a first draft with a TODO wherever a person must decide
//
// The map:
//   { "app": "apps/brand-native", "links": ["apps/brand-native/src/slices"],
//     "events": { "client_job_en_route": { "roles": ["client"], "channels": ["email", "push"], "surfaces": ["alert", "card", "widget"], "opens": "/account/jobs/:id" },
//                 "staff_daily_digest":  { "roles": ["staff"],  "channels": ["email"], "surfaces": [], "opens": null, "why": "a morning email, nothing to open" } } }
//   channels  email, text, push (an alert on the phone), inbox (the notices inside the app or portal), telegram, whatsapp
//   surfaces  alert (the phone's own banner), card (Lock Screen and Dynamic Island), widget (Home and Lock Screen), badge
//   opens     the page a tap opens, with :id for a part that changes; for more than one role either one page or { "client": "/a", "staff": "/b" }.
//             null only when no phone surface is used, with "why"
//   links     optional: files or folders whose quoted paths ('/account/jobs/:id': ...) are what the app opens; each address must be there too
// It fails on: a registry code with no row, a row whose code is in no registry (and is not marked "extra": "<where it comes from>"),
// an unknown channel or surface, an alert with no push, a phone surface with no address, and an address the app cannot open.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CHANNELS = ['email', 'text', 'push', 'inbox', 'telegram', 'whatsapp'];
export const SURFACES = ['alert', 'card', 'widget', 'badge'];
const ROW = /^\| *`([a-z][a-z0-9_.]+)` *\| *([^|]*?) *\| *([^|]*?) *\|/gm;

/** [{code, to, category}] of a registry. */
export const registryRows = (text) => [...text.matchAll(ROW)].map((m) => ({ code: m[1], to: m[2], category: m[3] }));

const parts = (p) => p.split('/').filter(Boolean);
const wild = (s) => s === '*' || s.startsWith(':') || s.startsWith('[');
const rest = (s) => s === '*' || s.startsWith('[...') || s.startsWith('[[...');
/** Does a page of the app (`/a/[id]`, `/a/:id`, `/a/*`) take this address? A changing part of the address never lands on a fixed page. */
export function opens(page, address) {
  const a = parts(page), b = parts(address);
  for (let i = 0; i < a.length; i++) {
    if (rest(a[i])) return b.length > i || a[i].startsWith('[[');
    if (b[i] === undefined || !(wild(a[i]) || a[i] === b[i])) return false;
  }
  return a.length === b.length;
}
const files = (p) => (!existsSync(p) ? [] : statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => files(join(p, f))) : /\.(tsx?|m?js|json)$/.test(p) && !/\.test\./.test(p) ? [p] : []);

export function check({ root = process.cwd(), map: mapFile = 'docs/notifications/map.json', registry = 'docs/notifications/registry.md', app } = {}) {
  const errors = [];
  const at = (f) => resolve(root, f);
  for (const f of [mapFile, registry]) if (!existsSync(at(f))) return { errors: [`${f} is missing${f === mapFile ? ': make a first draft with --init' : ''}`], events: 0, addresses: 0 };
  let m;
  try { m = JSON.parse(readFileSync(at(mapFile), 'utf8')); } catch (e) { return { errors: [`${mapFile} is not JSON: ${e.message}`], events: 0, addresses: 0 }; }
  const events = m.events ?? {};
  const codes = new Set(registryRows(readFileSync(at(registry), 'utf8')).map((r) => r.code));
  const dir = app ?? m.app;
  const parity = dir && at(join(dir, 'parity.json'));
  if (!parity || !existsSync(parity)) return { errors: [`${dir ? `${dir}/parity.json` : '"app" (the folder of the phone app)'} is missing: the addresses cannot be checked`], events: 0, addresses: 0 };
  const pages = Object.entries(JSON.parse(readFileSync(parity, 'utf8'))).filter(([p, s]) => p.startsWith('/') && typeof s === 'string' && !s.startsWith('none')).map(([p]) => p);
  const linkFiles = (m.links ?? []).flatMap((f) => { const got = files(at(f)); if (!got.length) errors.push(`links: ${f} has no files`); return got; });
  const links = m.links ? [...new Set(linkFiles.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/['"`](\/[A-Za-z0-9/_:*[\].-]*)['"`]\s*:/g)].map((x) => x[1])))] : null;
  if (codes.size === 0) errors.push(`${registry} has no rows`);
  for (const c of codes) if (!events[c]) errors.push(`${c}: in the registry, not in the map`);
  let addresses = 0;
  for (const [code, e] of Object.entries(events)) {
    const bad = (s) => errors.push(`${code}: ${s}`);
    if (!codes.has(code) && !e.extra) bad('not in the registry (a row of its own there, or "extra": where it comes from)');
    const roles = e.roles ?? [], channels = e.channels ?? [], surfaces = e.surfaces ?? [];
    if (JSON.stringify(e).includes('TODO')) bad('still has a TODO');
    if (!roles.length) bad('no role');
    if (!channels.length && !surfaces.length) bad('reaches nobody: no channel');
    for (const c of channels) if (!CHANNELS.includes(c)) bad(`unknown channel "${c}"`);
    for (const s of surfaces) if (!SURFACES.includes(s)) bad(`unknown surface "${s}"`);
    if (surfaces.includes('alert') !== channels.includes('push')) bad('"push" and "alert" go together');
    const o = e.opens;
    if (o === null || o === undefined) {
      if (surfaces.length) bad('shows on the phone and opens nothing');
      else if (!e.why) bad('opens nothing and does not say why');
      continue;
    }
    const each = typeof o === 'string' ? [['', o]] : Object.entries(o);
    if (typeof o !== 'string') for (const r of roles) if (!o[r]) bad(`no address for ${r}`);
    for (const [r, a] of each) {
      addresses++;
      if (typeof a !== 'string' || !/^\/(?!\/)[A-Za-z0-9/_:.-]*$/.test(a)) { bad(`"${a}" is not an address`); continue; }
      if (r && !roles.includes(r)) bad(`an address for ${r}, who is not in roles`);
      if (!pages.some((p) => opens(p, a))) bad(`the app has no screen for ${a}`);
      else if (links && !links.some((p) => opens(p, a))) bad(`${a} is not in the app's links`);
    }
  }
  return { errors, events: Object.keys(events).length, addresses };
}

/** A first draft: who and by email from the registry; push for what a person acts on; the role's home page as the address. */
export function draft({ root = process.cwd(), registry = 'docs/notifications/registry.md', app } = {}) {
  const dir = app ?? (existsSync(resolve(root, 'apps')) ? readdirSync(resolve(root, 'apps')).map((d) => `apps/${d}`).find((d) => existsSync(resolve(root, d, 'parity.json'))) : undefined) ?? 'TODO';
  const events = {};
  for (const r of registryRows(readFileSync(resolve(root, registry), 'utf8'))) {
    const roles = r.to.split(/\s*(?:,|\/|\band\b)\s*/).map((x) => x.trim().toLowerCase().replace(/[^a-z_ -]/g, '').replace(/[ -]+/g, '_')).filter(Boolean);
    const push = !/marketing|account|digest/i.test(r.category);
    events[r.code] = push ? { roles, channels: ['email', 'push'], surfaces: ['alert'], opens: 'TODO' } : { roles, channels: ['email'], surfaces: [], opens: null, why: `${r.category}: email only` };
  }
  return { app: dir, events };
}
/** One event a line, so a change reads well in a review. */
export const print = (m) => `{\n${Object.entries(m).filter(([k]) => k !== 'events').map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('')} "events": {\n${Object.entries(m.events).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v).replace(/([,:])(?=["[{\]n])/g, '$1 ')}`).join(',\n')}\n }\n}\n`;

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
  const opt = { map: arg('map') ?? 'docs/notifications/map.json', registry: arg('registry') ?? 'docs/notifications/registry.md', app: arg('app') };
  if (process.argv.includes('--init')) {
    if (existsSync(opt.map)) { console.error(`${opt.map} exists already`); process.exit(1); }
    const d = draft(opt);
    writeFileSync(opt.map, print(d));
    console.log(`${opt.map}: ${Object.keys(d.events).length} events drafted. Replace every TODO, then run almash-notification-map.`);
  } else {
    const r = check(opt);
    if (r.errors.length) { console.error(`notification map: ${r.errors.length} problem(s)\n${r.errors.map((e) => `  ${e}`).join('\n')}`); process.exit(1); }
    console.log(`notification map: ${r.events} events, ${r.addresses} addresses the app opens`);
  }
}
