// Parity matrix helpers (REQ-094): every website route maps to a native screen, or to "none: <reason>" for a route
// that is not a page a person uses (for example a redirect). Pure TypeScript.

/** A Next.js app-router page file path (relative to src/app) to its route, or null when it is not a public or portal page. */
export function routeOf(pageFile: string): string | null {
  const parts = pageFile.replace(/\\/g, '/').split('/');
  if (parts.pop() !== 'page.tsx') return null;
  const segs = parts.filter((s) => s && !/^\(.*\)$/.test(s) && !s.startsWith('@'));
  if (segs[0] === 'api' || segs[0] === 'internal' || segs[0] === 'sso') return null;
  return '/' + segs.join('/');
}

export type Mapping = Record<string, string>; // route -> screen file under src/screens (no extension) or "none: reason"

export type ParityResult = { routes: number; unmapped: string[]; stale: string[]; missingScreens: string[]; shells: string[] };

export function checkParity(routes: string[], map: Mapping, screenExists: (name: string) => boolean, shellHits: string[]): ParityResult {
  const set = new Set(routes);
  const unmapped = routes.filter((r) => !(r in map)).sort();
  const stale = Object.keys(map).filter((r) => !set.has(r)).sort();
  const missingScreens = Object.entries(map)
    .filter(([, v]) => !v.startsWith('none:') && !screenExists(v))
    .map(([r, v]) => `${r} -> ${v}`)
    .sort();
  const badNone = Object.entries(map).filter(([, v]) => v.startsWith('none:') && v.slice(5).trim().length < 8).map(([r]) => `${r} (reason too short)`);
  return { routes: routes.length, unmapped, stale, missingScreens: [...missingScreens, ...badNone], shells: shellHits };
}

/** Lines in app source that make a screen a shell: a WebView, or a link that opens the website in place of a screen. */
export const SHELL_PATTERNS = [/react-native-webview/, /<WebView\b/, /expo-web-browser/, /Linking\.openURL\(\s*`?\$\{?[A-Za-z_.]*(site|SITE)/];
