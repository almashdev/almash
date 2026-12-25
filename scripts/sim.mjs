// The iPhone and iPad Simulator for scripts/native-shots.mjs and scripts/native-widgets.mjs (REQ-120).
import { execFileSync, spawnSync } from 'node:child_process';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 180_000, stdio: ['ignore', 'pipe', 'pipe'], ...o });
export const sim = (...a) => sh('xcrun', ['simctl', ...a]);
export const say = (m) => console.log(`${new Date().toISOString().slice(11, 19)} ${m}`);

/** The newest runtime's device: by device type for the Duo, by name for the rest. Made when the Mac does not have it yet. */
export function device(kind) {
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

/** Starts it, installs the app, and lets the app's links open without "Open in ...?" over the picture. */
export async function start(id, app, bundle, scheme) {
  sim('boot', id);
  sh('xcrun', ['simctl', 'bootstatus', id, '-b'], { timeout: 900_000 });
  // A Simulator's first start keeps these 7 GB Macs busy for minutes and an app opened then looks stuck: wait for it.
  for (let i = 0; i < 40 && Number(sh('sysctl', ['-n', 'vm.loadavg']).match(/[\d.]+/)[0]) > 20; i++) await sleep(15_000);
  say(`load ${sh('sysctl', ['-n', 'vm.loadavg']).trim()}`);
  sim('install', id, app);
  spawnSync('xcrun', ['simctl', 'spawn', id, 'defaults', 'write', 'com.apple.launchservices.schemeapproval', `com.apple.CoreSimulator.CoreSimulatorBridge-->${scheme}`, bundle]);
  sim('status_bar', id, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100');
}
