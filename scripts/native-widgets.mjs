#!/usr/bin/env node
// A brand's Home and Lock Screen widgets, Lock Screen card and Dynamic Island seen with data on the iPhone Simulator (REQ-120).
// Called by .github/workflows/native-shots.yml:
//   node native-widgets.mjs --app <App.app> --bundle <id> --scheme <scheme> --name <app name> --site <the brand's saved site> --out <folder>
// The saved site is a node script of the brand (made-up people only) on port 4602, where this build of the app looks. It exports:
//   serve(port)        starts it, and returns { show(who), close() }: `show` changes whose day it answers
//   signIn             the app link that signs the saved person in
//   people             [{ who, home: 'words|that must|show', live: 'words' or null }], the first one signs in; home words stand on the widget
//   menu               words of the app icon's menu
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { device, say, sh, sim, sleep, start } from './sim.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const [app, bundle, scheme, name] = ['app', 'bundle', 'scheme', 'name'].map((n) => arg(n));
const out = resolve(arg('out', 'shots'));
mkdirSync(out, { recursive: true });
const brand = await import(pathToFileURL(resolve(arg('site'))));
const site = await brand.serve(4602);
const id = device('iphone');
await start(id, app, bundle, scheme);
const check = join(import.meta.dirname, 'widget-check');
const errors = (r) => [...new Set(`${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /SEEN|error:/.test(l)))].join('\n');
const xcode = (action, more, env = {}) => spawnSync('xcodebuild', [action, '-project', 'WidgetCheck.xcodeproj', '-scheme', 'WidgetCheck', '-destination', `id=${id}`, '-derivedDataPath', 'build', ...more, 'CODE_SIGN_IDENTITY=-'],
  { cwd: check, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 2_400_000, env: { ...process.env, ...env } });
sh('xcodegen', ['-q'], { cwd: check });
// Built once, and nothing runs without it: a test run on a check that did not build says only that an app could not be installed.
const built = xcode('build-for-testing', []);
say(`the check: ${built.status === 0 ? 'built' : 'DID NOT BUILD'}\n${errors(built)}`);
if (built.status !== 0) { console.log('::error::the widget check did not build'); await site.close(); process.exit(1); }
let failed = 0;
function look(tests, picture = '', want = '') {
  const r = xcode('test-without-building', tests.map((t) => `-only-testing:WidgetCheck/WidgetCheck/${t}`), { TEST_RUNNER_OUT: out, TEST_RUNNER_APP: name, TEST_RUNNER_NAME: picture, TEST_RUNNER_WANT: want });
  say(`${tests.join(', ')} ${picture}: ${r.status === 0 ? 'ok' : 'FAILED'}\n${errors(r)}`);
  if (r.status !== 0) { failed++; console.log(`::error::${tests.join(', ')} ${picture} failed`); }
}
/** The end of every run: what the phone says of the widget's data (GlanceStorage.swift) and of its drawing code, and small pictures. */
async function end() {
  await site.close();
  const log = spawnSync('xcrun', ['simctl', 'spawn', id, 'log', 'show', '--last', '150m', '--style', 'compact', '--predicate', 'eventMessage CONTAINS "[Glance]" OR eventMessage CONTAINS "ExpoWidgets"'], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 180_000 });
  say(`the phone's log:\n${(log.stdout ?? '').split('\n').filter((l) => /Glance\]|rror|not kept/.test(l)).slice(0, 30).map((l) => l.slice(0, 400)).join('\n')}`);
  for (const f of readdirSync(out).filter((x) => x.endsWith('.png'))) sh('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1500', join(out, f), '--out', join(out, f.replace(/png$/, 'jpg'))]);
  process.exit(failed ? 1 : 0);
}
/** The app opens, reads this person's day, hands it to the widget and the card, and closes. */
async function day(who) {
  site.show(who);
  sim('launch', '--terminate-running-process', id, bundle); await sleep(25_000);
  spawnSync('xcrun', ['simctl', 'io', id, 'screenshot', join(out, `app-${who}.png`)]);
}
const [first, ...others] = brand.people;
site.show(first.who);
sim('launch', id, bundle); await sleep(15_000);
sim('openurl', id, `${scheme}://${brand.signIn}`); await sleep(10_000);
await day(first.who);
look(['testHomeAdd'], first.who, first.home);
// A slow Mac can lose one picture, and that ends the step. It goes on with the sizes not added yet; without a widget the rest proves nothing.
const missing = () => ['large', 'medium', 'small'].filter((w) => !existsSync(join(out, `home-added-${w}.png`)));
if (missing().length) { failed--; say(`not added: ${missing().join(', ')}. Once more`); look(['testHomeAdd'], first.who, first.home); }
if (missing().length) { console.log(`::error::the widget is not on the Home Screen (${missing().join(', ')}): the run ends here`); await end(); }
if (first.live) { look(['testIsland'], first.who, first.live); look(['testLock'], first.who, first.live); }
if (brand.menu) look(['testMenu'], '', brand.menu);
for (const p of others) {
  await day(p.who); look(['testHome'], p.who, p.home);
  if (p.live) { look(['testIsland'], p.who, p.live); look(['testLock'], p.who, p.live); }
}
// with a day on it: an empty widget shows few of the dark colours
sim('ui', id, 'appearance', 'dark'); await day(first.who);
look(['testHome'], 'dark', first.home); look(['testLockAdd'], 'dark', first.home);
await end();
