#!/usr/bin/env node
// A finger on a brand's app on the Simulator (REQ-120, REQ-135; first built for CleanGuys): it taps, types with the keyboard up, sends a photo,
// draws a signature and takes pictures, also on an OPENED iPhone Duo, where Maestro can neither touch nor see. Needs xcodegen on the Mac.
//   node node_modules/@almash/kit/bin/sim-hand.mjs --id <Simulator> --bundle <bundle id> --out <folder> [--opened] '[["type","Your message","Hello","chat"],["tap","Send"],["shot","sent"]]'
// The app must already be open on the right page. Every step: assets/sim-hand/Hand.swift. It is built once a Mac, and fails with the reason of the step that failed.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? '' : process.argv[i + 1]; };
const [id, bundle, out] = ['id', 'bundle', 'out'].map(arg); const steps = process.argv.at(-1);
if (!id || !bundle || !out || !Array.isArray(JSON.parse(steps))) { console.error('usage: see the top of this file'); process.exit(2); }
const at = join(tmpdir(), 'almash-sim-hand'), ready = join(at, 'built'); mkdirSync(out, { recursive: true });
const xcode = (action, more, env = {}) => spawnSync('xcodebuild', [action, '-project', 'Hand.xcodeproj', '-scheme', 'Hand', '-destination', `id=${id}`, '-derivedDataPath', 'build', ...more, 'CODE_SIGN_IDENTITY=-'],
  { cwd: at, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900_000, env: { ...process.env, ...env } });
const check = (r, what) => {
  const said = [...new Set(`${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /SEEN|error:/.test(l)))].join('\n').slice(0, 2000); if (said) console.log(said);
  if (r.status !== 0) { console.log(`::error::${what}`); process.exit(1); }
};
if (!existsSync(ready)) {
  cpSync(join(import.meta.dirname, '../assets/sim-hand'), at, { recursive: true }); execFileSync('xcodegen', ['-q'], { cwd: at });
  // a Mac's own keyboard hides the phone's, and the first keyboard of a new phone shows a lesson over the keys
  spawnSync('defaults', ['write', 'com.apple.iphonesimulator', 'ConnectHardwareKeyboard', '-bool', 'false']);
  spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.keyboard.preferences', 'DidShowContinuousPathIntroduction', '-bool', 'true']);
  check(xcode('build-for-testing', []), 'the finger did not build'); mkdirSync(ready);
}
check(xcode('test-without-building', ['-only-testing:Hand/Hand/testSteps'],
  { TEST_RUNNER_BUNDLE: bundle, TEST_RUNNER_OUT: resolve(out), TEST_RUNNER_STEPS: steps, ...(process.argv.includes('--opened') ? { TEST_RUNNER_OPENED: '1' } : {}) }), 'the finger stopped (above)');
