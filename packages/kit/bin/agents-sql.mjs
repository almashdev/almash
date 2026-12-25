#!/usr/bin/env node
// REQ-050: a business's agents live in docs/agents/: agents.json ({business, banned, roles: [{role, label, preview_only, tools: [...]}]}),
// rules.md (the rules every agent of the business gets) and <role>.md (one brief per role). This prints the seed for a migration:
//   node node_modules/@almash/kit/bin/agents-sql.mjs            the statement, to paste at the end of the migration
//   node node_modules/@almash/kit/bin/agents-sql.mjs --check    fails when the last migration that seeds the agents says something else
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function seedSql(dir) {
  const read = (f) => readFileSync(join(dir, f), 'utf8').trim();
  const a = JSON.parse(read('agents.json'));
  const seed = { business: a.business, ...(a.sites ? { sites: a.sites } : {}), rules: read('rules.md'), banned: a.banned ?? '', roles: a.roles.map((r) => ({ ...r, brief: read(`${r.role}.md`) })) };
  const json = JSON.stringify(seed);
  if (json.includes('$agents$')) throw new Error('docs/agents may not contain $agents$');
  return `select app._agent_seed($agents$${json}$agents$);`;
}

/** The last seed in the migrations, or null. */
export function lastSeed(migrations) {
  for (const f of readdirSync(migrations).filter((x) => /^\d+.*\.sql$/.test(x)).sort().reverse()) {
    const m = [...readFileSync(join(migrations, f), 'utf8').matchAll(/select app\._agent_seed\(\$agents\$[\s\S]*?\$agents\$\);/g)].pop();
    if (m) return { file: f, sql: m[0] };
  }
  return null;
}

if (process.argv[1]?.endsWith('agents-sql.mjs')) {
  const sql = seedSql('docs/agents');
  if (!process.argv.includes('--check')) console.log(sql);
  else {
    const last = lastSeed('db/migrations');
    if (last?.sql !== sql) { console.error(`docs/agents and ${last?.file ?? 'the migrations'} differ: add a migration with the output of agents-sql.mjs.`); process.exit(1); }
    console.log(`agents: docs/agents and ${last.file} agree`);
  }
}
