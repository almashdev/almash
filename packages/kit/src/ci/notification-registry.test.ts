import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error: a plain .mjs bin without types
import { raisedIn, sqlBodies } from '../../bin/emails-raised.mjs';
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
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/quotes.ts'), "send('quote_ready'); send('quote_expired');\n");
  const r = check({ root });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /^quote_expired/);
  assert.deepEqual(r.warnings, []);
  assert.equal(check({ root, ignore: ['quote_expired'] }).ok, true);
  assert.equal(check({ root, registry: 'nope.md' }).ok, false);
});

test('a template nothing sends fails the build (REQ-150)', () => {
  const root = mkdtempSync(join(tmpdir(), 'raised-'));
  for (const d of ['emails', 'docs/notifications', 'db/migrations', 'src/emails']) mkdirSync(join(root, d), { recursive: true });
  const codes = ['welcome', 'quote_ready', 'quote_lost', 'quote_kept', 'quote_late', 'paid', 'offer_gone', 'offer_open', 'named'];
  writeFileSync(join(root, 'emails/catalogue.json'), JSON.stringify(codes.map((code) => ({ code, to: 'client' }))));
  writeFileSync(join(root, 'docs/notifications/registry.md'), codes.map((c) => `| \`${c}\` | client |`).join('\n'));
  writeFileSync(join(root, 'src/emails/templates.ts'), "export const T = {\n  welcome: { subject: 'x' } };\nexport const names = ['welcome'];\n");
  // listed in a table and compared with, never sent: welcome. Written again without its notice: quote_lost. A patch to the
  // last definition, its first text ending in a comment: quote_kept; in plain quotes: quote_late. A name put together: offer_*.
  writeFileSync(join(root, 'db/migrations/0001_a.sql'), `insert into app.notice (code) values ('welcome');
create function app.q(p jsonb) returns void language plpgsql as $$ begin perform app.notify('quote_lost'); end $$;
create function app.r() returns void language plpgsql as $$ begin perform app.notify('quote_ready'); if x.code = 'welcome' or code not in ('a', 'welcome') then return; end if; end $$;`);
  writeFileSync(join(root, 'db/migrations/0002_b.sql'), `create or replace function app.q(p jsonb) returns void language plpgsql as $$ begin null; end $$;
select pg_temp.patch_fn('app.r()'::regprocedure, $o$  -- the end
  -- of it$o$, $n$perform app.notify('quote_kept');
  -- the client's side$n$);
select pg_temp.patch_fn('app.r()'::regprocedure, 'end if;', 'end if; perform app.notify(''quote_late'');');
create function app.s() returns trigger language plpgsql as $$ begin perform app.notify('offer_' || new.status, new.email); end $$;`);
  writeFileSync(join(root, 'src/pay.ts'), "// sends 'named' one day\nexport const go = () => send('paid');\n");
  const words = (r: { errors: string[] }) => r.errors.map((e) => e.split(':')[0]).sort();
  assert.deepEqual(words(check({ root })), ['named', 'quote_lost', 'welcome']);
  const list = (v: unknown) => writeFileSync(join(root, 'docs/notifications/not-raised.json'), JSON.stringify(v));
  list({ named: 'sent by the sign-in service itself', welcome: 'sent by the sign-in service itself', quote_lost: 'short' });
  assert.deepEqual(words(check({ root })), ['quote_lost']);
  list({ named: 'sent by the sign-in service itself', welcome: 'sent by the sign-in service itself', quote_lost: 'sent by the sign-in service itself', paid: 'sent by the sign-in service itself' });
  assert.deepEqual(words(check({ root })), ['paid']);
});

test('a function renamed by a wrapper still counts, a comparison does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rename-'));
  const f = join(dir, '0001_a.sql');
  writeFileSync(f, `create function app.tick() returns void language plpgsql as $$ begin perform app.notify('late'); end $$;
alter function app.tick() rename to tick_old;
create function app.tick() returns void language plpgsql as $$ begin perform app.tick_old(); end $$;`);
  assert.equal(raisedIn(sqlBodies([f]), 'late'), true);
  assert.equal(raisedIn("where code <> 'late' and t.code in ('x', 'late')", 'late'), false);
});
