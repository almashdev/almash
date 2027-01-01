// The App Store and Google Play app: a Capacitor shell that opens the brand's site. The shell adds a token to the
// WebView's user agent (apps/<brand>/capacitor.config.ts, appendUserAgent), so the site can tell the app from a browser
// on the server (dynamic pages: the alerts card) and before the first paint (the inline script in the root layout sets
// <html data-shell="app">, which hides the web-only parts). No imports: shared by the server, the client, the app's
// config and the unit tests. One copy for every brand (REQ-078); each brand calls nativeShell() with its own values.

export type AppPlatform = 'ios' | 'android';
export interface AppShell { version: number; platform: AppPlatform }

export interface NativeShellConfig {
  /** The user agent word, e.g. "AjarApp": the token is "AjarApp/<shell version> <platform>". Letters only. */
  uaName: string;
  /** The store app's bundle and package id (App Store, Google Play, Firebase, the app links files). */
  appId: string;
  /** The site's own host names (with and without www): links to them open inside the app. */
  hosts: readonly string[];
  /** Paths that are not pages and stay out of the app (besides /api, /internal, /sso, /og, sitemaps, llms, .well-known). */
  excludePaths?: readonly string[];
}

export interface NativeShell {
  APP_UA: string;
  APP_ID: string;
  appShellOf(ua: string | null | undefined): AppShell | null;
  isAppShell(ua: string | null | undefined): boolean;
  SHELL_MARK_SCRIPT: string;
  appPathOf(raw: string | null | undefined, hosts?: readonly string[]): string | null;
  appleAppSiteAssociation(teamId: string | null | undefined): Record<string, unknown> | null;
  androidAssetLinks(fingerprints: string | null | undefined): unknown[] | null;
}

function safePath(p: string): string | null {
  // control characters and backslashes never: a path only
  return /^\/[^\\\s]*$/.test(p) && !/[\u0000-\u001f]/.test(p) ? p : null;
}

export function nativeShell(c: NativeShellConfig): NativeShell {
  if (!/^[A-Za-z]{2,40}$/.test(c.uaName)) throw new Error('uaName must be letters only');
  const APP_UA = `${c.uaName}/`;
  const APP_ID = c.appId;
  const re = new RegExp(`${c.uaName}\\/(\\d{1,3}) (ios|android)\\b`);

  /** The app shell this user agent is, or null for a browser. */
  const appShellOf = (ua: string | null | undefined): AppShell | null => {
    const m = re.exec(ua ?? '');
    return m ? { version: Number(m[1]), platform: m[2] as AppPlatform } : null;
  };

  /**
   * Where a link that opened the app should go inside it: a path of this site (universal links, app links, a tapped
   * alert's page), or null for anything else (another site, a script URL). Accepts the site's own addresses (with or
   * without www), the app's start address and a bare path.
   */
  const appPathOf = (raw: string | null | undefined, hosts: readonly string[] = c.hosts): string | null => {
    const s = (raw ?? '').trim();
    if (!s) return null;
    if (s.startsWith('/') && !s.startsWith('//') && !s.startsWith('/\\')) return safePath(s);
    let u: URL;
    try { u = new URL(s); } catch { return null; }
    if (u.protocol !== 'https:' || !hosts.includes(u.hostname.toLowerCase()) || u.username || u.password) return null;
    return safePath(u.pathname + u.search + u.hash);
  };

  /** The universal links (iOS) file. Null: the team id is not set yet (the file answers 404). */
  const appleAppSiteAssociation = (teamId: string | null | undefined): Record<string, unknown> | null => {
    const team = (teamId ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{10}$/.test(team)) return null;
    const app = `${team}.${APP_ID}`;
    return {
      applinks: {
        details: [{
          appIDs: [app],
          // every page opens in the app, except files and feeds that are not pages
          components: [
            { '/': '/api/*', exclude: true, comment: 'the site\'s programs' },
            ...(c.excludePaths ?? []).map((p) => ({ '/': p, exclude: true })),
            { '/': '/internal/*', exclude: true }, { '/': '/sso/*', exclude: true }, { '/': '/og*', exclude: true },
            { '/': '/sitemap*', exclude: true }, { '/': '/llms*', exclude: true }, { '/': '/.well-known/*', exclude: true },
            { '/': '/*' }
          ]
        }]
      },
      // passwords saved for the site fill in the app's sign-in
      webcredentials: { apps: [app] }
    };
  };

  /** The app links (Android) file. Null: no signing fingerprint is set yet. */
  const androidAssetLinks = (fingerprints: string | null | undefined): unknown[] | null => {
    const prints = (fingerprints ?? '').split(/[\s,]+/).map((f) => f.trim().toUpperCase()).filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));
    if (!prints.length) return null;
    return [{
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: { namespace: 'android_app', package_name: APP_ID, sha256_cert_fingerprints: [...new Set(prints)] }
    }];
  };

  return {
    APP_UA, APP_ID, appShellOf, isAppShell: (ua) => appShellOf(ua) !== null,
    /** The inline script of the root layout: marks <html> before the first paint, so web-only parts never flash. */
    SHELL_MARK_SCRIPT: `try{var m=/${c.uaName}\\/\\d{1,3} (ios|android)\\b/.exec(navigator.userAgent);if(m){var d=document.documentElement;d.setAttribute('data-shell','app');d.setAttribute('data-platform',m[1])}}catch(e){}`,
    appPathOf, appleAppSiteAssociation, androidAssetLinks
  };
}

/** Back in the app after this long away: Face ID or the fingerprint again. */
export const UNLOCK_AFTER_MS = 5 * 60_000;

/** The app came back to the front: ask again when it was away at least this long (or the time is unknown). */
export function lockDue(awayAt: number | null, now: number, after = UNLOCK_AFTER_MS): boolean {
  return awayAt === null ? false : now - awayAt >= after;
}
