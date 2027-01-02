import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
// @ts-expect-error: a plain .mjs bin without types
import { addresses, check, oddDates, takes } from '../../bin/alert-links.mjs';

const site = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), 'links-'));
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); }
  return root;
};
const fn = (body: string) => `create function app.f(p uuid) returns void language plpgsql as $$ begin ${body} end $$;\n`;
const pages = { 'src/app/staff/leads/[id]/page.tsx': '', 'src/app/(site)/account/page.tsx': '', 'src/app/[...rest]/page.tsx': '' };

test('an alert with no page fails, a corrected one does not (REQ-156)', () => {
  const wrong = { ...pages, 'db/migrations/0001_a.sql': fn(`perform app.alert('x', '/staff/listings/' || p); perform app.alert('y', '/staff/leads/' || p || '#notes');`) };
  const errors = check(site(wrong)).errors;
  assert.equal(errors.length, 1, 'the page that takes every address counts for nothing');
  assert.match(errors[0], /^\/staff\/listings\/\*/);
  const put = `select pg_temp.patch_fn('app.f(uuid)'::regprocedure, $o$'/staff/listings/' || p$o$, $n$'/account'$n$);\n`;
  assert.deepEqual(check(site({ ...wrong, 'db/migrations/0002_b.sql': put })).errors, []);
  assert.deepEqual(check(site({ ...wrong, 'next.config.ts': "async redirects() { return [{ source: '/staff/listings/:id', destination: '/account' }] }" })).errors, []);
});

test('a path that is no link needs its reason, and the reason goes when it is not needed', () => {
  const root = (list: object) => site({ ...pages, 'docs/notifications/links.json': JSON.stringify(list), 'db/migrations/0001_a.sql': fn(`v := '/start'; perform app.sub('/jobs/' || p);`), 'src/app/subcontractor/jobs/[id]/page.tsx': '' });
  assert.deepEqual(check(root({ under: ['/subcontractor'], ignore: { '/start': 'the first word of a chat, no page' } })).errors, []);
  assert.equal(check(root({ under: ['/subcontractor'], ignore: { '/start': 'chat' } })).errors.length, 1);
  assert.equal(check(root({ under: ['/subcontractor'], ignore: { '/start': 'the first word of a chat, no page', '/gone': 'was a stored key before' } })).errors.length, 1);
});

test('an alert that opens a list fails: it names the record, its row, or the reason the page itself is the matter', () => {
  const files = { ...pages, 'src/app/staff/leads/page.tsx': '' }, body = (url: string) => ({ ...files, 'db/migrations/0001_a.sql': fn(`perform app.raise_task('call_back', 'Call them', ${url});`) });
  const run = (url: string, list?: object) => check(site({ ...body(url), ...(list ? { 'docs/notifications/links.json': JSON.stringify(list) } : {}) })).errors;
  assert.equal(run(`'/staff/leads'`, { pages: {} }).length, 1);
  assert.match(run(`'/staff/leads'`, { pages: {} })[0], /in app.f: this opens a list/);
  for (const ok of [`'/staff/leads/' || p`, `'/staff/leads?on=' || p`]) assert.deepEqual(run(ok, { pages: {} }), [], ok);
  assert.deepEqual(run(`'/staff/leads'`, { pages: { '/staff/leads app.f': 'it counts all the leads of the week' } }), []);
  assert.equal(run(`'/staff/leads'`, { pages: { '/staff/leads app.f': 'a count' } }).length, 1, 'the reason is in words');
  assert.equal(run(`'/staff/leads/' || p`, { pages: { '/staff/leads app.f': 'it counts all the leads of the week' } }).length, 1, 'a reason nobody needs goes');
  assert.deepEqual(run(`'/staff/leads'`), [], 'a business says with "pages" that its links were gone through');
});

test('patterns, comparisons and the tail of an address are not read as links', () => {
  assert.deepEqual([...addresses(`if v ~ '/staff' or v like '/admin/%' or replace(v, '/old', '/new') = v then x := v_base || '/more'; end if; y := '/a/' || id || '/b';`).keys()], ['/a/*/b']);
  assert.deepEqual([...addresses(`v := app.setting_text('site_origin') || '/gone'; w := v_site || '/lost'; x := app.origin() || '/away';`).keys()], ['/gone', '/lost', '/away'], 'a full address in an email counts');
  assert.equal(takes('/a/[id]', '/a/*'), true);
  assert.equal(takes('/a/new', '/a/*'), false);
  assert.equal(takes('/a/[id]', '/a'), false);
});

test('a date people read has no zero in front and no 24 hour clock, in every file after the one that put them right', () => {
  assert.deepEqual([...oddDates(`to_char(d, 'Mon DD') to_char(d, 'FMMonth FMDD, HH24:MI') to_char(d, 'FMMonth FMDD, YYYY at FMHH12:MI am') to_char(d, 'YYYY-MM-DD HH24:MI')`).keys()], ['Mon DD', 'FMMonth FMDD, HH24:MI']);
  const files = { ...pages, 'db/migrations/0001_a.sql': fn(`x := to_char(now(), 'Mon DD');`) };
  assert.equal(check(site(files)).errors.length, 1);
  assert.deepEqual(check(site({ ...files, 'docs/notifications/links.json': '{"datesAfter": "0001"}' })).errors, []);
});
