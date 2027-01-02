#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// npx almash-contract-test [base-url]: checks a running business app against the v1 contract (spec section 7).
// An installed kit (node_modules, kit-vX.Y.Z tag) runs its built dist/ (Node strips no types there); the kit's own repo runs the source.
const { runConformance, report } = await import(import.meta.url.includes('/node_modules/') ? '../dist/internal/conformance.js' : '../src/internal/conformance.ts');

const e = process.env;
const base = process.argv[2] ?? e.ALMASH_CONTRACT_BASE;
if (!base || !e.ALMASH_CONTRACT_KEY_ID || !e.ALMASH_CONTRACT_SECRET) {
  console.error('usage: ALMASH_CONTRACT_KEY_ID=... ALMASH_CONTRACT_SECRET=... [ALMASH_CONTRACT_OTHER_KEY_ID/_OTHER_SECRET] [ALMASH_CONTRACT_ACTOR_MONEY/_ACTOR_NOMONEY] [ALMASH_CONTRACT_UNSUPPORTED=/leads,...] [ALMASH_CONTRACT_STAFF_ID] almash-contract-test <base-url>');
  process.exit(2);
}
const checks = await runConformance({
  base: base.replace(/\/$/, ''),
  key: { id: e.ALMASH_CONTRACT_KEY_ID, secret: e.ALMASH_CONTRACT_SECRET },
  otherKey: e.ALMASH_CONTRACT_OTHER_KEY_ID ? { id: e.ALMASH_CONTRACT_OTHER_KEY_ID, secret: e.ALMASH_CONTRACT_OTHER_SECRET ?? '' } : undefined,
  actors: { money: e.ALMASH_CONTRACT_ACTOR_MONEY, noMoney: e.ALMASH_CONTRACT_ACTOR_NOMONEY },
  unsupported: (e.ALMASH_CONTRACT_UNSUPPORTED ?? '').split(',').filter(Boolean),
  staffId: e.ALMASH_CONTRACT_STAFF_ID || undefined
});
const r = report(checks);
console.log(r.text);
console.log(`\n${r.passed} passed, ${r.failed} failed`);
process.exit(r.failed ? 1 : 0);
