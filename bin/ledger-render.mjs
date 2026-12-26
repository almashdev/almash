#!/usr/bin/env node
// Render a ledger SQL template for one business.
//   node node_modules/@almash/kit/bin/ledger-render.mjs core --tz America/Toronto --party-table app.account [--only functions] [--replace]
// Templates: core, kit-payments, chart-ca. --only keeps the named sections (tables, functions, hooks, grants), comma
// separated. --replace writes `create or replace function` so an installed ledger moves to this version in place.
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// The ledger's own version (it was the @almash/ledger package, 1.0.0, before it moved into the kit, REQ-078). Every
// brand's newest ledger migration carries this rendered text, so it changes only with a ledger change and a new migration.
export const LEDGER_VERSION = '1.0.0';
export const DEFAULTS = {
  TZ: 'America/Toronto', STAFF_TABLE: 'app.staff', PARTY_TABLE: 'app.account', PAYABLE_CODE: '2000', PAYABLE_NAME: 'Payouts payable',
  CURRENCY_SQL: "'CAD'::text", TO_BASE_SQL: 'p_cents', ACCOUNTING_URL: '/staff/accounting', GRANTS_SQL: '', SWEEP_GRANTS_SQL: '',
};
const SAFE = { TZ: /^[A-Za-z_]+\/[A-Za-z_]+$/, STAFF_TABLE: /^[a-z_]+\.[a-z_]+$/, PARTY_TABLE: /^[a-z_]+\.[a-z_]+$/, PAYABLE_CODE: /^[0-9]{4}$/, PAYABLE_NAME: /^[A-Za-z /-]{2,60}$/, ACCOUNTING_URL: /^\/[a-z0-9/_-]+$/ };

/** The template text with every placeholder filled; throws on an unknown or unsafe value so nothing half-rendered is run. */
export function render(name, vars = {}, { only = null, replace = false } = {}) {
  if (!/^[a-z-]+$/.test(name)) throw new Error(`unknown template ${name}`);
  let sql = readFileSync(join(here, '..', 'src', 'ledger', 'sql', `${name}.sql.tmpl`), 'utf8');
  const v = { ...DEFAULTS, ...vars, LEDGER_VERSION };
  for (const [k, re] of Object.entries(SAFE)) if (!re.test(v[k])) throw new Error(`${k} has an unsafe value`);
  if (only) {
    const want = new Set(only);
    const parts = sql.split(/^-- @section ([a-z]+)\n/m);  // [head, name, body, name, body, ...]
    let out = parts[0];
    for (let i = 1; i < parts.length; i += 2) if (want.has(parts[i])) out += `-- @section ${parts[i]}\n${parts[i + 1]}`;
    sql = out;
  }
  if (replace) sql = sql.replace(/^create function /gm, 'create or replace function ');
  sql = sql.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => { if (!(k in v)) throw new Error(`no value for ${k}`); return v[k]; });
  return sql;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [name, ...rest] = process.argv.slice(2);
  const vars = {}; const opt = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--replace') opt.replace = true;
    else if (a === '--only') opt.only = rest[++i].split(',');
    else if (a.startsWith('--')) vars[a.slice(2).replace(/-/g, '_').toUpperCase()] = rest[++i];
  }
  process.stdout.write(render(name, vars, opt));
}
