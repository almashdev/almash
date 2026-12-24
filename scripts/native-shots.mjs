#!/usr/bin/env node
// Looks at a brand's app on one Simulator and saves a picture of every screen in every shape (REQ-120). Called by
// .github/workflows/native-shots.yml:
//   node native-shots.mjs --kind duo|iphone|ipad --app <App.app> --bundle <id> --scheme <scheme> --out <folder>
// Screens come from the SCREENS environment value, a JSON list of {name, path}. duoctl (DUOCTL) folds, turns and touches the
// iPhone Duo Simulator; Apple's simctl can do none of that. The result.json says for each picture its size and whether the app
// was still running, and the run fails when the app stopped, a fold was refused or every picture of a shape is missing.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const [kind, app, bundle, scheme, out] = ['kind', 'app', 'bundle', 'scheme', 'out'].map((n) => arg(n));
const settle = Number(arg('settle', 5)) * 1000;
const screens = JSON.parse(process.env.SCREENS || '[]');
if (!kind || !app || !bundle || !scheme || !out || !screens.length) { console.error('usage: see the top of this file'); process.exit(2); }
mkdirSync(out, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 180_000, stdio: ['ignore', 'pipe', 'pipe'], ...o });
const sim = (...a) => sh('xcrun', ['simctl', ...a]);
const result = { kind, pictures: [], faults: [] };
const say = (m) => console.log(`${new Date().toISOString().slice(11, 19)} ${m}`);
const fault = (m) => { result.faults.push(m); console.log(`::error::${kind}: ${m}`); };

/** The newest runtime's device: by device type for the Duo, by name for the rest. Made when the Mac does not have it yet. */
function device() {
  const want = { duo: /iPhone-Duo$/, iphone: /iPhone-\d+-Pro$/, ipad: /iPad-Pro-13-inch/ }[kind];
  const all = Object.entries(JSON.parse(sim('list', 'devices', 'available', '-j')).devices)
    .flatMap(([rt, ds]) => ds.map((d) => ({ ...d, rt }))).filter((d) => want.test(d.deviceTypeIdentifier.replace(/-M\d.*$/, '')) || want.test(d.deviceTypeIdentifier));
  const newest = (a, b) => b.localeCompare(a, 'en', { numeric: true });
  all.sort((a, b) => newest(a.rt, b.rt) || newest(a.deviceTypeIdentifier, b.deviceTypeIdentifier));
  if (all[0]) return all[0].udid;
  const runtime = JSON.parse(sim('list', 'runtimes', '-j')).runtimes.filter((r) => r.isAvailable && r.platform === 'iOS').sort((a, b) => newest(a.version, b.version))[0];
  const type = JSON.parse(sim('list', 'devicetypes', '-j')).devicetypes.map((t) => t.identifier).filter((t) => want.test(t)).sort(newest)[0];
  if (!runtime || !type) throw new Error(`this Mac has no ${kind} Simulator (Xcode 27.1 or newer is needed for the iPhone Duo)`);
  return sim('create', `shots-${kind}`, type, runtime.identifier).trim();
}

const id = device();
const duo = (...a) => sh('python3', [process.env.DUOCTL, '-d', id, ...a.map(String)]);
const running = () => new RegExp(bundle.replaceAll('.', '\\.')).test(spawnSync('xcrun', ['simctl', 'spawn', id, 'launchctl', 'list'], { encoding: 'utf8', timeout: 60_000 }).stdout ?? '');
let stopped = false;
async function launch() { sim('launch', '--terminate-running-process', id, bundle); await sleep(9000); stopped = false; }
async function picture(name) {
  const file = join(out, `${name}.png`);
  try {
    if (kind === 'duo') duo('screenshot', file); else sim('io', id, 'screenshot', file);
    const size = sh('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file]).match(/\d+$/gm).join('x');
    sh('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '-Z', '1300', file, '--out', file.replace(/png$/, 'jpg')]);
    const alive = running();
    result.pictures.push({ name, size, alive });
    say(`${name} ${size}${alive ? '' : ' APP NOT RUNNING'}`);
    if (!alive && !stopped) { stopped = true; fault(`the app was not running at ${name}`); await launch(); }
  } catch (e) { fault(`no picture of ${name}: ${String(e.stderr || e.message).trim().slice(0, 300)}`); }
}
async function open(path) { sim('openurl', id, `${scheme}://${path}`); await sleep(settle); }
async function tour(shape, list = screens) { for (const s of list) { try { await open(s.path); } catch (e) { fault(`${s.name} did not open: ${e.message.slice(0, 200)}`); continue; } await picture(`${shape}-${s.name}`); } }
async function step(name, run) { say(`== ${name}`); try { await run(); return true; } catch (e) { fault(`${name}: ${String(e.stderr || e.message).trim().slice(0, 300)}`); return false; } }

say(`device ${id}`);
sim('boot', id);
sh('xcrun', ['simctl', 'bootstatus', id, '-b'], { timeout: 900_000 });
// A Simulator's first start keeps these 7 GB Macs busy for minutes and an app opened then looks stuck: wait for it.
for (let i = 0; i < 40 && Number(sh('sysctl', ['-n', 'vm.loadavg']).match(/[\d.]+/)[0]) > 20; i++) await sleep(15_000);
say(`load ${sh('sysctl', ['-n', 'vm.loadavg']).trim()}`);
sim('install', id, app);
// Without this the first link shows "Open in ...?" over every picture.
spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.launchservices.schemeapproval', `com.apple.CoreSimulator.CoreSimulatorBridge-->${scheme}`, bundle]);
sim('status_bar', id, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');
await launch();
if (!running()) await launch(); // a first start on a busy Mac can be cut off once
if (!running()) { fault('the app closes as soon as it starts: see the crash report below'); process.exit(1); }
const few = screens.slice(0, 4);
const look = async (dark) => { sim('ui', id, 'appearance', dark ? 'dark' : 'light'); await sleep(1500); };
const text = async (size) => { sim('ui', id, 'content_size', size); await sleep(1500); };

if (kind === 'duo') {
  await step('folded', async () => { duo('close'); await sleep(2000); await tour('folded'); });
  await step('folded, scrolled with a finger', async () => {
    const s = screens[Math.min(1, screens.length - 1)];
    await open(s.path); duo('swipe', 200, 520, 200, 160); await sleep(1500); await picture(`folded-scrolled-${s.name}`);
    duo('swipe', 200, 300, 200, 420); await sleep(2500); await picture(`folded-scrolled-back-${s.name}`);
  });
  await step('opened with that screen up', async () => {
    duo('open', '--duration', 1); await sleep(2500); await picture('opened-same-screen');
    duo('close', '--duration', 1); await sleep(2500); await picture('closed-same-screen');
  });
  await step('open, wide', async () => { duo('open'); duo('rotate', 'landscape'); await sleep(1500); await tour('open-wide'); });
  await step('open, tall', async () => { duo('rotate', 'portrait'); await sleep(1500); await tour('open-tall'); });
  await step('half open', async () => { duo('half', '--duration', 1); await sleep(2000); await tour('half', few); duo('open'); });
  await step('dark', async () => { await look(true); await tour('open-tall-dark', few); duo('close'); await sleep(2000); await tour('folded-dark', few); await look(false); });
  await step('large text', async () => { await text('accessibility-large'); await tour('folded-large-text', few); duo('open'); await sleep(2000); await tour('open-large-text', few); await text('large'); });
} else {
  await tour('tall');
  await step('dark', async () => { await look(true); await tour('tall-dark', few); await look(false); });
  await step('large text', async () => { await text('accessibility-large'); await tour('tall-large-text', few); await text('large'); });
}
writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 1));
say(`${result.pictures.length} pictures, ${result.faults.length} faults`);
process.exit(result.faults.length ? 1 : 0);
