// REQ-120: the config plugin for the widget, the Lock Screen and Dynamic Island card and the app icon's quick actions. It applies
// expo-widgets itself (a brand does not list that one) and changes what it makes:
//   - the app and the widget share their data through a keychain group, not an App Group: no registration in the Apple Developer
//     account (GlanceStorage.swift). With a team id the group is written out; with none Xcode fills it in as it signs
//   - a card whose drawing code is not on the phone says its own words (GlanceFallback.swift), never an empty black box
//   - a card Apple ended after 8 hours stays on the Lock Screen up to 4 more, and expo-widgets no longer lists it: the app clears it
//   - a quick action that opens a closed app is kept until the app asks (Expo 58 opens apps through a scene)
//   - alerts may wake the app, so the widget is read again with them
// In app.json: ["@almash/kit/native-app/glance-plugin", { "name": "Brand", "description": "...", "symbol": "house.fill", "brand": "#112233", "back": "#101010" }]
// The team id: `teamId`, else ios.appleTeamId, else APP_APPLE_TEAM_ID in the environment.
const fs = require('node:fs');
const path = require('node:path');

const VERSION = '58.0.33'; // the expo-widgets the changes below were written against
const EXT = 'ExpoWidgetsTarget';
const FAMILIES = ['systemSmall', 'systemMedium', 'systemLarge', 'accessoryCircular', 'accessoryRectangular', 'accessoryInline'];
const PATCHES = [
  ['Widgets/WidgetLiveActivity.swift', `      WidgetsDynamicView(name: context.activityID, kind: .liveActivity, node: node)
    } else {
      EmptyView()
    }
  }
}

private struct LiveActivityBannerView`, `      WidgetsDynamicView(name: context.activityID, kind: .liveActivity, node: node)
    } else if nodes.isEmpty {
      GlanceSectionFallback(sectionName: sectionName, props: context.state.props)
    }
  }
}

private struct LiveActivityBannerView`],
  ['Widgets/WidgetLiveActivity.swift', `    } else if let node = nodes["banner"] as? [String: Any] {
      WidgetsDynamicView(name: context.activityID, kind: .liveActivity, node: node)
    } else {
      EmptyView()
    }`, `    } else if let node = nodes["banner"] as? [String: Any] {
      WidgetsDynamicView(name: context.activityID, kind: .liveActivity, node: node)
    } else {
      GlanceFallback(props: context.state.props)
    }`],
  ['LiveActivityFactory.swift', `  func getInstances() throws -> [LiveActivity] {
`, `  static func clearEnded() {
    for activity in Activity<LiveActivityAttributes>.activities where activity.activityState == .ended {
      Task { await activity.end(nil, dismissalPolicy: .immediate) }
    }
  }

  func getInstances() throws -> [LiveActivity] {
    Self.clearEnded()
`],
  ['Widgets/LiveActivityBanner.swift', '      EmptyView()\n', '      GlanceFallback(props: context.state.props)\n'],
  ['Widgets/Utils.swift', '    return ["banner": createRedBox(message: error.message)]\n', '    return [:]\n'],
];
const QUICK = ['AppDelegate.swift', '    NotificationCenter.default.post(name: Notification.Name(onQuickAction), object: shortcutItem)\n',
  '    initialAction = shortcutItem\n    NotificationCenter.default.post(name: Notification.Name(onQuickAction), object: shortcutItem)\n'];

/** Changes one place in a package's source. Already changed is fine; other code stops the build here instead of shipping an empty box. */
function patch(file, from, to) {
  const s = fs.readFileSync(file, 'utf8');
  if (s.includes(to)) return;
  if (s.split(from).length !== 2) throw new Error(`${file} changed: update @almash/kit/native-app/glance-plugin (written for expo-widgets ${VERSION})`);
  fs.writeFileSync(file, s.replace(from, () => to));
}
const calls = (s) => [...new Set([...s.matchAll(/static (?:func|var) (\w+)/g)].map((m) => m[1]))].filter((n) => !['query', 'write', 'read', 'group'].includes(n)).sort().join();
const word = (v, what) => { if (typeof v !== 'string' || !v || /["\\\r\n]/.test(v)) throw new Error(`glance-plugin: "${what}" is missing or has a quote in it`); return v; };
const hex = (v, what) => { if (!/^#[0-9a-f]{6}$/i.test(v ?? '')) throw new Error(`glance-plugin: "${what}" is a colour like #112233`); return v; };
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function packageDir(root, name) {
  try { return path.dirname(require.resolve(`${name}/package.json`, { paths: [root] })); } catch { return null; }
}

function changeSources(root, o) {
  const dir = packageDir(root, 'expo-widgets');
  const { version } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  if (version !== VERSION) throw new Error(`glance-plugin is written for expo-widgets ${VERSION}, the app has ${version}: pin it exactly in package.json`);
  const lib = path.join(dir, 'ios');
  const words = { __NAME__: o.name, __SYMBOL__: o.symbol, __BRAND__: o.brand, __BACK__: o.back };
  fs.writeFileSync(path.join(lib, 'Widgets/GlanceFallback.swift'), fs.readFileSync(path.join(__dirname, 'GlanceFallback.swift'), 'utf8').replace(/__[A-Z]+__/g, (k) => words[k]));
  for (const [f, from, to] of PATCHES) patch(path.join(lib, f), from, to);
  const file = path.join(lib, 'WidgetsStorage.swift');
  const ours = fs.readFileSync(path.join(__dirname, 'GlanceStorage.swift'), 'utf8');
  if (calls(fs.readFileSync(file, 'utf8')) !== calls(ours)) throw new Error(`${file} changed: update GlanceStorage.swift of the kit's glance-plugin`);
  fs.writeFileSync(file, ours);
  const quick = packageDir(root, 'expo-quick-actions');
  if (quick) patch(path.join(quick, 'ios', QUICK[0]), QUICK[1], QUICK[2]);
}

// Expo's own plugins write 'development' where nothing stands, and an app from the store or TestFlight signed that way gets no
// alert and no card. A value the brand sets itself stays.
const alertsFromApple = (ios) => { ios.entitlements = { 'aps-environment': 'production', ...ios.entitlements }; };

module.exports = function withGlance(config, options = {}) {
  const { withAndroidManifest, withDangerousMod, withEntitlementsPlist, withInfoPlist } = require('expo/config-plugins');
  const o = { name: word(options.name ?? config.name, 'name'), description: word(options.description, 'description'), symbol: word(options.symbol, 'symbol'), brand: hex(options.brand, 'brand'), back: hex(options.back, 'back') };
  const app = config.ios?.bundleIdentifier;
  if (!app) throw new Error('glance-plugin: ios.bundleIdentifier is missing');
  const team = options.teamId || config.ios.appleTeamId || process.env.APP_APPLE_TEAM_ID || '';
  if (team && !/^[A-Z0-9]{10}$/.test(team)) throw new Error('glance-plugin: the Apple team id is 10 letters and digits');
  if (team) config.ios.appleTeamId = team;
  alertsFromApple(config.ios);
  const prefix = team ? `${team}.` : '$(AppIdentifierPrefix)';
  const group = `${prefix}${app}.glance`;
  const ext = `${app}.${EXT}`;
  const oldGroup = `group.${app}`;
  const noAppGroup = (e) => {
    if (!e?.['com.apple.security.application-groups']) return;
    const left = e['com.apple.security.application-groups'].filter((g) => g !== oldGroup);
    if (left.length) e['com.apple.security.application-groups'] = left; else delete e['com.apple.security.application-groups'];
  };

  // the changes registered first run last, so these see what expo-widgets made
  config = withEntitlementsPlist(config, (c) => {
    noAppGroup(c.modResults); noAppGroup(c.ios?.entitlements);
    // the app's own group stays first: that is where the sign-in is kept, out of the widget's reach
    const had = c.modResults['keychain-access-groups'] ?? [`${prefix}${app}`];
    c.modResults['keychain-access-groups'] = [...new Set([...had, group])];
    return c;
  });
  config = withInfoPlist(config, (c) => {
    c.modResults.GlanceKeychainGroup = group;
    c.modResults.UIBackgroundModes = [...new Set([...(c.modResults.UIBackgroundModes ?? []), 'remote-notification'])];
    return c;
  });
  config = withDangerousMod(config, ['ios', (c) => {
    changeSources(c.modRequest.projectRoot, o);
    const dir = path.join(c.modRequest.platformProjectRoot, EXT);
    const ent = path.join(dir, `${EXT}.entitlements`), info = path.join(dir, 'Info.plist');
    if (!fs.existsSync(ent) || !fs.existsSync(info)) throw new Error(`${dir} is missing: the widget would not see the app's data`);
    fs.writeFileSync(ent, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>keychain-access-groups</key><array><string>${xml(group)}</string></array></dict></plist>
`);
    const s = fs.readFileSync(info, 'utf8');
    if (!s.includes('GlanceKeychainGroup')) fs.writeFileSync(info, s.replace(/<\/dict>\s*<\/plist>\s*$/, `  <key>GlanceKeychainGroup</key>\n  <string>${xml(group)}</string>\n</dict>\n</plist>\n`));
    return c;
  }]);
  // the widget's data never leaves the phone in Android's own backup
  config = withAndroidManifest(config, (c) => { const a = c.modResults.manifest.application?.[0]; if (a) a.$['android:allowBackup'] = 'false'; return c; });

  const layouts = { ios: 'src/widgets/glance.ios.tsx', android: 'src/widgets/glance.android.tsx', ...options.layouts };
  const widgetsPlugin = require(require.resolve('expo-widgets/app.plugin.js', { paths: [config._internal?.projectRoot ?? process.cwd()] }));
  config = (widgetsPlugin.default ?? widgetsPlugin)(config, {
    bundleIdentifier: ext, groupIdentifier: oldGroup, enableAndroid: true,
    // without this Apple gives no token for a card, and the server could neither start nor change one
    enablePushNotifications: true,
    widgets: [{ name: 'Glance', displayName: o.name, description: o.description,
      ios: { supportedFamilies: FAMILIES, initialLayout: layouts.ios,
        // Edit Widget > Show: the app fills the list with the person's own choices (glance-sync.ts)
        configuration: { title: o.name, description: 'Choose what this widget shows.', parameters: { show: { title: 'Show', type: 'enum', dynamic: true, values: [{ name: 'Automatic', value: 'Automatic' }], default: 'Automatic' } } } },
      android: { minWidth: 180, minHeight: 110, targetCellWidth: 4, targetCellHeight: 2, resizeMode: 'both', initialLayout: layouts.android } }],
  });
  // the build service reads the extension's entitlements from here
  for (const e of config.extra?.eas?.build?.experimental?.ios?.appExtensions ?? []) {
    if (e.targetName !== EXT) continue;
    noAppGroup(e.entitlements);
    e.entitlements = { ...e.entitlements, 'keychain-access-groups': [group] };
  }
  return config;
};
module.exports.patch = patch;
module.exports.alertsFromApple = alertsFromApple;
module.exports.PATCHES = PATCHES;
