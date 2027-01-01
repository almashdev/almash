import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
// @ts-expect-error a command line file, plain JavaScript
import { check, draft, opens, print } from '../../bin/notification-map.mjs';

const REG = '| Code | Goes to | Category | Moment | Wired in code |\n| --- | --- | --- | --- | --- |\n| `client_job_en_route` | client | transactional | On the way | yes |\n| `client_offers` | client | marketing | Offers | yes |\n';
function brand(events: Record<string, unknown> | null, over: Record<string, unknown> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'nmap-'));
  mkdirSync(join(root, 'docs/notifications'), { recursive: true }); mkdirSync(join(root, 'apps/x-native/src'), { recursive: true });
  writeFileSync(join(root, 'docs/notifications/registry.md'), REG);
  writeFileSync(join(root, 'apps/x-native/parity.json'), JSON.stringify({ '/account': 'Home', '/account/jobs/[id]': 'Job', '/account/old/[id]': 'none: gone' }));
  writeFileSync(join(root, 'apps/x-native/src/links.ts'), "export const links = { '/account/jobs/:id': 'Job' };\n");
  if (events) writeFileSync(join(root, 'docs/notifications/map.json'), JSON.stringify({ app: 'apps/x-native', ...over, events }));
  return root;
}
const good = { client_job_en_route: { roles: ['client'], channels: ['email', 'push'], surfaces: ['alert', 'card'], opens: '/account/jobs/:id' }, client_offers: { roles: ['client'], channels: ['email'], surfaces: [], opens: null, why: 'marketing' } };
const errs = (events: Record<string, unknown> | null, over = {}) => check({ root: brand(events, over) }).errors as string[];

test('a complete map passes, also against the app\'s own link files', () => {
  assert.deepEqual(errs(good), []);
  assert.deepEqual(errs(good, { links: ['apps/x-native/src'] }), []);
});
test('it names what is missing or cannot open', () => {
  const one = (o: object) => errs({ ...good, client_job_en_route: { ...good.client_job_en_route, ...o } }).join('\n');
  assert.match(errs({ client_offers: good.client_offers }).join(), /client_job_en_route: in the registry, not in the map/);
  assert.match(one({ opens: '/account/nowhere' }), /no screen for \/account\/nowhere/);
  assert.match(one({ opens: '/account/old/:id' }), /no screen for/);
  assert.match(one({ opens: null }), /opens nothing/);
  assert.match(one({ opens: 'TODO' }), /TODO/);
  assert.match(one({ channels: ['email'] }), /go together/);
  assert.match(one({ channels: ['email', 'push', 'fax'] }), /unknown channel "fax"/);
  assert.match(one({ roles: ['client', 'staff'], opens: { client: '/account' } }), /no address for staff/);
  assert.match(errs({ ...good, ghost: { ...good.client_offers } }).join(), /ghost: not in the registry/);
  assert.match(errs(good, { links: ['nothing'] }).join(), /links: nothing has no files/);
  assert.match(errs({ ...good, client_job_en_route: { ...good.client_job_en_route, opens: '/account' } }, { links: ['apps/x-native/src'] }).join(), /\/account is not in the app's links/);
  assert.match(errs(null).join(), /--init/);
});
test('a changing part of an address never counts as a fixed page', () => {
  assert.equal(opens('/account/jobs/new', '/account/jobs/:id'), false);
  assert.equal(opens('/account/jobs/[id]', '/account/jobs/:id'), true);
  assert.equal(opens('/get/*', '/get/a/b'), true);
  assert.equal(opens('/account', '/account/jobs'), false);
});
test('the draft has a row for every event and does not pass until a person has finished it', () => {
  const root = brand(null);
  const d = draft({ root });
  assert.deepEqual(Object.keys(d.events), ['client_job_en_route', 'client_offers']);
  assert.deepEqual(JSON.parse(print(d)), d);
  writeFileSync(join(root, 'docs/notifications/map.json'), print(d));
  assert.deepEqual(check({ root }).errors, ['client_job_en_route: still has a TODO', 'client_job_en_route: "TODO" is not an address']);
});
