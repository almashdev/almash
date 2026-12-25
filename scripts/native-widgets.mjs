#!/usr/bin/env node
// A brand's Home and Lock Screen widgets, Lock Screen card and Dynamic Island seen with data on the iPhone Simulator (REQ-120).
// Called by .github/workflows/native-widgets.yml:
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
sh('xcodegen', ['-q'], { cwd: check });
let failed = 0;
function look(tests, picture = '', want = '') {
  const built = existsSync(join(check, 'build'));
  const r = spawnSync('xcodebuild', [built ? 'test-without-building' : 'test', '-project', 'WidgetCheck.xcodeproj', '-scheme', 'WidgetCheck', '-destination', `id=${id}`, '-derivedDataPath', 'build', ...tests.map((t) => `-only-testing:WidgetCheck/WidgetCheck/${t}`), 'CODE_SIGN_IDENTITY=-'],
    { cwd: check, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900_000, env: { ...process.env, TEST_RUNNER_OUT: out, TEST_RUNNER_APP: name, TEST_RUNNER_NAME: picture, TEST_RUNNER_WANT: want } });
  const lines = `${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /SEEN|error:/.test(l));
  say(`${tests.join(', ')} ${picture}: ${r.status === 0 ? 'ok' : 'FAILED'}\n${[...new Set(lines)].join('\n')}`);
  if (r.status !== 0) { failed++; console.log(`::error::${tests.join(', ')} ${picture} failed`); }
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
if (first.live) { look(['testIsland'], first.who, first.live); look(['testLock'], first.who, first.live); }
if (brand.menu) look(['testMenu'], '', brand.menu);
for (const p of others) {
  await day(p.who); look(['testHome'], p.who, p.home);
  if (p.live) { look(['testIsland'], p.who, p.live); look(['testLock'], p.who, p.live); }
}
sim('ui', id, 'appearance', 'dark'); await sleep(3000);
look(['testHome'], 'dark'); look(['testLockAdd'], 'dark');
await site.close();
for (const f of readdirSync(out).filter((x) => x.endsWith('.png'))) sh('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '-Z', '1500', join(out, f), '--out', join(out, f.replace(/png$/, 'jpg'))]);
process.exit(failed ? 1 : 0);
