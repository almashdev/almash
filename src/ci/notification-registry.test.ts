import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error: a plain .mjs bin without types
import { check, codesFromJson, codesFromTs, registryCodes } from '../../bin/check-notification-registry.mjs';

test('codes come from a JSON catalogue and a TypeScript template map', () => {
  assert.deepEqual([...codesFromJson('{"emails": [{"code": "quote_ready", "to": "client"}, {"code": "SAVE10"}, {"sample": {"code": "x_y_z"}}]}')], ['quote_ready']);
  assert.deepEqual([...codesFromTs("const T = {\n  quote_ready: { category: 'x' },\n  proposal_sent: (d, c) => mail(d),\n    nested_key: {\n};")], ['quote_ready', 'proposal_sent']);
  assert.deepEqual([...registryCodes('| Code | x |\n| `quote_ready` | client |\n')], ['quote_ready']);
});

test('a catalogue code with no registry row fails; the kit investor rows never warn', () => {
  const root = mkdtempSync(join(tmpdir(), 'reg-'));
  mkdirSync(join(root, 'emails')); mkdirSync(join(root, 'docs/notifications'), { recursive: true });
  writeFileSync(join(root, 'emails/catalogue.json'), '[{"code": "quote_ready", "to": "client"}, {"code": "quote_expired", "to": "client"}]');
  writeFileSync(join(root, 'docs/notifications/registry.md'), '| `quote_ready` | client |\n| `investor_invite` | investor |\n');
  const r = check({ root });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /^quote_expired/);
  assert.deepEqual(r.warnings, []);
  assert.equal(check({ root, ignore: ['quote_expired'] }).ok, true);
  assert.equal(check({ root, registry: 'nope.md' }).ok, false);
});
