#!/usr/bin/env node
// almash-learn: guides, academy and investor deck content of a business repository (kit learn). Run from the
// repository root with Node's type stripping, as the npm scripts do:
//
//   node --experimental-strip-types --no-warnings packages/kit/bin/learn.mjs <command>
//
//   build       docs/guides/src/*.md -> docs/guides/content/*.json, and docs/releases -> the investor updates file
//   migration   a new numbered content migration when the guides or the academy changed since the last one
//   check       sources parse, generated files and the last content migration are current, the academy and the deck
//               are valid, every **bold label** of a guide is on a screen, and changed screens came with their guide,
//               What's new and release note (src/learn/release.ts) (exit 1 on any problem)
//   sql         prints sql/learn.sql.tmpl filled from learn.config.json (the tables migration, written once)
//
// Configuration: learn.config.json at the repository root. The how-to: docs/kit/guides-academy-deck.md (platform repo).
// An installed kit (node_modules, kit-vX.Y.Z tag) runs its built dist/ (Node strips no types there); the kit's own repo runs the source.
const installed = import.meta.url.includes('/node_modules/');
const { check, generate, learnSql, loadConfig, writeMigration } = await import(installed ? '../dist/learn/build.js' : '../src/learn/build.ts');

const root = process.cwd();
const cmd = process.argv[2];
const c = loadConfig(root);
if (cmd === 'build') {
  const changed = generate(root, c);
  console.log(changed.length ? `learn build: wrote ${changed.join(', ')}` : 'learn build: everything current');
} else if (cmd === 'migration') {
  generate(root, c);
  const name = writeMigration(root, c);
  console.log(name ? `learn migration: wrote ${c.migrations}/${name}` : 'learn migration: the last content migration is current');
} else if (cmd === 'check') {
  const { releaseCheck } = await import(installed ? '../dist/learn/release.js' : '../src/learn/release.ts');
  const [a, b] = [await check(root, c), releaseCheck(root, c)];
  const problems = [...a.problems, ...b.problems], notices = [...a.notices, ...b.notices];
  for (const n of notices) console.log(`notice: ${n}`);
  if (problems.length) { console.log(problems.join('\n')); console.log(`LEARN CHECK FAILED: ${problems.length} problem(s)`); process.exit(1); }
  console.log('learn check passed');
} else if (cmd === 'sql') {
  process.stdout.write(learnSql(c));
} else {
  console.log('usage: learn.mjs build | migration | check | sql');
  process.exit(2);
}
