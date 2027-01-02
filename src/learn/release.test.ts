import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isIgnored, optOuts, pageRoute, releaseCheck, screenLabels } from './release.ts';
import type { LearnConfig } from './build.ts';

const c: LearnConfig = { business: 'T', roles: ['sales'], migrations: 'db/migrations', guides: { src: 'docs/guides/src', out: 'docs/guides/content' }, academy: 'docs/academy', releases: 'docs/releases',
  deckUpdates: 'src/content/deck-updates.json', deck: 'src/content/deck.ts', ui: ['src', 'node_modules/@almash/kit/src/ui'], releaseIgnore: ['/blog'], sql: { staffTable: '', staffActive: '', staffAdmin: '' } };
const NOTES = 'src/features/whats-new/notes.ts';
const section = (slug: string, say: string) => JSON.stringify({ slug, title: 'One', lessons: [{ title: 'L', scenes: [{ caption: say }] }], questions: [] });

/** A repository on a branch off origin/main, or with `at` on main; `app` is the business folder in it. */
function repo(app = '') {
  const top = mkdtempSync(join(tmpdir(), 'learn-rel-'));
  const root = join(top, app);
  const git = (...a: string[]) => execFileSync('git', ['-C', top, '-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', ...a], { stdio: 'pipe' });
  const put = (f: string, text: string) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); };
  const commit = (msg = 'work') => { git('add', '-A'); git('commit', '-qm', msg, '--allow-empty'); };
  const main = () => git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('init', '-q');
  put('src/app/staff/page.tsx', '<><button>Save</button><button>Close the lead</button></>');
  put('docs/guides/src/staff.md', 'Press **Save**.');
  put('docs/academy/sections/one.json', section('one', 'Press Close the lead when it is done.'));
  put(NOTES, "export const N = [{ release: 'p1', summary: 'First' }];");
  put('docs/releases/r1.md', '# R1');
  commit('first'); main();
  return { root, git, put, commit, main, run: (ci = true) => releaseCheck(root, c, ci).problems.join('\n'), done: () => rmSync(top, { recursive: true, force: true }) };
}

test('labels a person reads, routes and the ignore list', () => {
  assert.deepEqual(screenLabels(`import { X } from '@/lib/x'; const K = 'MAX_ROWS'; const n = 'StaffHelp'; <b className="flex gap-2" title="Snooze a day">Got it</b>`).sort(), ['Got it', 'Snooze a day']);
  assert.equal(pageRoute('src/app/(portal)/staff/[id]/page.tsx'), '/staff/[id]');
  assert.equal(pageRoute('src/app/page.tsx'), '/');
  assert.equal(pageRoute('src/app/staff/Table.tsx'), null);
  assert.ok(isIgnored('src/app/blog/[slug]/Body.tsx', ['/blog']) && isIgnored('src/server/x.ts', ['src/server']) && isIgnored('src/app/page.tsx', ['/']));
  assert.ok(!isIgnored('src/app/blogger/page.tsx', ['/blog']) && !isIgnored('src/app/staff/page.tsx', ['/', 'src/server']) && !isIgnored('src/server2/x.ts', ['src/server']));
});
test('an opt-out needs a reason', () => {
  const o = optOuts('Guide: none, wording only\nWhat\u2019s new: none, not visible\nDeck: none\nAcademy: none, .\nGuide: changed');
  assert.deepEqual([...o.ok], ['Guide', "What's new"]); assert.deepEqual(o.empty, ['Deck', 'Academy']);
});

test('changed screens need a guide, a What\'s new note, a release note and a corrected academy section', () => {
  const r = repo();
  r.git('checkout', '-qb', 'work'); r.commit();
  assert.equal(r.run(), '', 'nothing changed');
  r.put('src/app/staff/page.tsx', '<><b className="big">Save</b><button>Close the lead</button></>'); r.commit();
  assert.equal(r.run(), '', 'a style change is no screen change');
  r.put('src/app/blog/page.tsx', '<h1>Ten tips</h1>'); r.commit();
  assert.equal(r.run(), '', 'an ignored route');
  r.put('src/app/staff/page.tsx', '<><button>Save</button><button>Mark lost</button></>');
  r.put('src/app/staff/leads/page.tsx', '<h1>Leads</h1>'); r.commit();
  const p = r.run();
  for (const want of ['Guide:', "What's new:", 'Deck:', 'Academy:.*one \\(Close the lead\\)', 'new routes: /staff/leads', 'new labels: .*Mark lost', 'removed labels: Close the lead']) assert.match(p, new RegExp(want));
  r.put('docs/guides/src/staff.md', 'Press **Mark lost**.');
  r.put(NOTES, "export const N = [{ release: 'p2', summary: 'Second' }, { release: 'p1', summary: 'First' }];");
  r.put('docs/releases/r2.md', '# R2');
  assert.match(r.run(), /missing:\n {2}Academy:/, 'only the academy is left');
  r.put('docs/academy/sections/one.json', section('one', 'Press Mark lost when it is done.'));
  assert.equal(r.run(), '');
  r.done();
});
test('opt-out lines in a commit message excuse a change, and an empty one does not', () => {
  const r = repo();
  r.git('checkout', '-qb', 'work');
  r.put('src/app/staff/page.tsx', '<><button>Save</button><button>Close the lead</button><p>Two left</p></>');
  r.commit("Small text\n\nGuide: none, a counter\nWhat's new: none, a counter\nDeck: none");
  assert.match(r.run(), /missing:\n {2}Deck:.*"Deck: none" needs a reason/);
  r.commit('Deck: none, a counter');
  assert.equal(r.run(), '');
  r.done();
});
test('an academy section that disappears always fails', () => {
  const r = repo();
  r.git('checkout', '-qb', 'work');
  r.put('docs/academy/sections/one.json', section('one-new', 'Press Save.')); r.commit('Academy: none, renamed');
  assert.match(r.run(), /academy\/one: the section is gone/);
  r.done();
});
test('on main the base is the last release tag, then the commit before; none at all fails in CI only', () => {
  const r = repo('site');
  assert.match(r.run(), /no commit to compare with.*fetch-depth: 0/);
  assert.equal(r.run(false), '');
  r.git('tag', 'r1');
  r.put('src/app/staff/leads/page.tsx', '<h1>Leads</h1>'); r.commit(); r.main();
  assert.match(r.run(), /new routes: \/staff\/leads/);
  r.commit('later'); r.main();
  assert.match(r.run(), /new routes: \/staff\/leads/, 'since the tag, not since the last commit');
  r.git('tag', '-d', 'r1');
  assert.equal(r.run(), '', 'the commit before changed nothing');
  r.done();
});
