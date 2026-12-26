// The daily check of the pages where customers pay (hub 0045, REQ-001; ported from CarmaCars REQ-1408, PCI DSS 6.4.3 and 11.6.1).
// One read of a page is compared with that page's last good read: the security headers, the places scripts may come from, every
// script inside the page and every script file of the site. Pure: the reads are in server/payment-pages.ts, the list of pages and
// what the last good read held are in hub.payment_page. What it sees and what it cannot: hub/docs/security/payment-pages.md.

/** The headers compared. One that is new on a page is kept without an alarm; one that changed or is gone is named. */
export const HEADERS = ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy'];
/** Expected on the very first read too, when there is nothing to compare with. */
const NEEDED = ['content-security-policy', 'strict-transport-security', 'x-content-type-options'];

/** Fixed code of React and of Cloudflare, by the SHA-256 of its text once the parts that differ per request are taken out. React
 *  sends each one only when a page's timing needs it, so they are known here and never depend on what the last read held.
 *  payment-page.test.ts makes React's ones again from the installed package, so an upgrade fails there and not as an alarm. */
export const FIXED: Record<string, string> = {
  'ae43f2863da498ae6e297e928af4b7bb581afa935a8f2f3105606210f5e134c0': 'React: puts a streamed part of the page in its place',
  '7a3c441a297b4368e7168f53d44323873b11a160d3567f2d4695187785c22646': 'React: shows a streamed part of the page',
  'e53a88761f342a08e20f9b94b73d8e8436b90e51addf7c4957a94ae17504f98a': 'React: shows a part of the page again after an error',
  '1c8c044fd61ba420d20d9c528c3c018543fab32c03d2f7db00f6ec8230db3785': 'React: the same, sent with its first call',
  'ee6bb81f4e9fc030a39a7c71affc4d1f2b900baa4b4c7af83361388d7c39599b': 'React: notes when the page was first drawn',
  '89efc667c6dddcd6365ad187d7d596ba9bb77771e94a69eccdae37e5ba921f7e': 'Cloudflare: the bot check, from the site\'s own address under /cdn-cgi/'
};

export const sha256 = async (s: string | Uint8Array<ArrayBuffer>): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s)), (b) => b.toString(16).padStart(2, '0')).join('');

/** The parts that differ per request, taken out: the ids React passes on, and Cloudflare's nonce, request id and time. */
export const fixedPart = (text: string): string => text
  .replace(/\$R[SCX]\("[^"\\]*"(?:,"[^"\\]*")*\)/g, '')
  .replace(/nonce='[A-Za-z0-9+/=]*'/g, "nonce=''")
  .replace(/__CF\$cv\$params=\{r:'[0-9a-f]*',t:'[A-Za-z0-9+/=]*'\}/g, '__CF$cv$params={}')
  .replace(/main\.js\?ray=[0-9a-f]*'/g, "main.js'")
  .trim();

/** Page data the framework hands to its own scripts, different on every request: the argument must be plain JSON, so it holds no code. */
const DATA_CALLS = [
  /^self\.__next_f\.push\(([\s\S]*)\)$/,
  /^\(self\.__next_[fs]=self\.__next_[fs]\|\|\[\]\)\.push\(([\s\S]*)\)$/,
  /^\(globalThis\["TURBOPACK"\] \|\| \(globalThis\["TURBOPACK"\] = \[\]\)\)\.push\(([\s\S]*)\);?$/
];
/** The words inside a data call; null when it is anything else. */
function dataOf(text: string): string | null {
  for (const call of DATA_CALLS) {
    const m = call.exec(text);
    if (!m) continue;
    try {
      const out: string[] = [];
      JSON.parse(m[1]!, (_k, v: unknown) => { if (typeof v === 'string') out.push(v); return v; });
      return out.join('\n');
    } catch { return null; }
  }
  return null;
}

/** The attributes of a script tag as the framework writes them (name="value", each once); null for anything else. */
const SCRIPT_ATTRS = new Set(['src', 'async', 'defer', 'nonce', 'id', 'type', 'crossorigin', 'integrity', 'nomodule']);
function attributes(s: string): Map<string, string> | null {
  if (!/^([ \t\r\n\f]+[\w-]+(="[^"]*")?)*[ \t\r\n\f]*$/.test(s)) return null;
  const out = new Map<string, string>();
  for (const m of s.matchAll(/\s+([\w-]+)(?:="([^"]*)")?/g)) {
    const k = m[1]!.toLowerCase();
    if (out.has(k) || !(SCRIPT_ATTRS.has(k) || k.startsWith('data-'))) return null;
    out.set(k, m[2] ?? '');
  }
  return out;
}

/** True when a script after this much of the page stands inside an svg or a formula, where a browser reads scripts by other rules. */
function insideDrawing(before: string): boolean {
  let open = 0;
  for (const m of before.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z][\w-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    if (/^(svg|math)$/i.test(m[2]!) && !m[0].endsWith('/>')) open += m[1] ? -1 : 1;
  }
  return open > 0;
}

/** What one read of a page holds. `at`: when the hub first saw this version. */
export interface PageSnapshot {
  version: string; at: string;
  headers: Record<string, string>;
  /** places a script may come from: named by the policy, a script tag, or the page's own data */
  hosts: string[];
  /** scripts written inside the page that are not known by FIXED: SHA-256 and length */
  inline: Record<string, number>;
  /** the site's own script files and the SHA-256 of each */
  files: Record<string, string>;
  /** anything about a script tag that no page of ours does */
  odd: string[];
}
export interface PageRead { headers: Record<string, string>; hosts: string[]; inline: Record<string, number>; files: string[]; odd: string[] }

/** Reads one page. @param site the page's own origin, https://name */
export async function readPaymentPage(page: { site: string; headers: Headers; html: string }): Promise<PageRead> {
  const raw = page.headers.get('content-security-policy') ?? '', own = new URL(page.site).host;
  const nonce = /'nonce-([A-Za-z0-9+/=_-]+)'/.exec(raw)?.[1] ?? '';
  const headers: Record<string, string> = {};
  for (const h of HEADERS) { const v = page.headers.get(h); if (v !== null) headers[h] = v.replace(/'nonce-[^']*'/g, "'nonce'").replace(/\s+/g, ' ').trim(); }

  const hosts = new Set<string>(), files = new Set<string>(), inline: Record<string, number> = {}, odd = new Set<string>();
  for (const d of raw.split(';').map((x) => x.trim().split(/\s+/))) {
    if (/^script-src(-elem)?$/i.test(d[0] ?? '')) for (const v of d.slice(1)) if (!v.startsWith("'")) hosts.add(v.replace(/^https:\/\/(?=.)/i, '').replace(/\/$/, '').toLowerCase());
  }
  const host = (h: string) => { if (h.toLowerCase() !== own) hosts.add(h.toLowerCase()); };

  const found: Array<{ attrs: string; body: string; before: string }> = [];
  let from = 0, before = '';
  // a browser ends a script at </script followed by a space, a slash or >, whatever stands behind it
  const rest = page.html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script(?=[\s/>])[^>]*>/gi, (all: string, attrs: string, body: string, at: number) => {
    before += page.html.slice(from, at); from = at + all.length;
    found.push({ attrs, body: body.trim(), before });
    return '';
  });
  if (/<script\b/i.test(rest)) odd.add('a script tag that does not close');
  for (const s of found) {
    const attrs = attributes(s.attrs);
    if (!attrs) { odd.add('a script tag that cannot be read'); continue; }
    if (insideDrawing(s.before)) { odd.add('a script inside a drawing'); continue; }
    // our code and React's data never hold these; with them a browser may end the script elsewhere than this check does
    if (/<!--|<script\b/i.test(s.body)) { odd.add('a script with another tag inside it'); continue; }
    const src = attrs.get('src');
    if (src !== undefined) {
      let u: URL | null = null;
      try { u = new URL(src || 'x:', page.site); } catch { /* named below */ }
      if (s.body || !u || !/^https?:$/.test(u.protocol)) odd.add(`a script from ${src.slice(0, 80) || 'an empty address'}`);
      else if (u.host !== own) host(u.host);
      else if (/^\/_next\/static\/[\w./~-]+\.js$/.test(u.pathname)) files.add(u.pathname);
      else if (!u.pathname.startsWith('/cdn-cgi/')) odd.add(`a script from ${u.pathname.slice(0, 80)}`);
      continue;
    }
    // data for search engines: a browser does not run it
    if (/^application\/(ld\+)?json$/.test(attrs.get('type') ?? '')) continue;
    const data = dataOf(s.body);
    if (data !== null) {
      // the framework adds a script named in its data once the page runs
      for (const m of data.matchAll(/(?:https?:)?\/\/([a-z0-9.-]+(?::\d+)?)\/[^\s"'<>\\]*\.m?js\b/gi)) host(m[1]!);
      continue;
    }
    const text = fixedPart(s.body), sha = await sha256(text);
    if (text === '' || text === ';' || sha in FIXED) continue;
    if (attrs.get('nonce') !== nonce || !nonce) odd.add(`a script in the page without the page's own key (${sha.slice(0, 12)})`);
    for (const m of text.matchAll(/(?:https?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi)) host(m[1]!);
    inline[sha] = text.length;
  }
  for (const m of page.html.matchAll(/static\/chunks\/[\w./~-]+?\.js\b/g)) files.add(`/_next/${m[0]}`);
  return { headers, hosts: [...hosts].sort(), inline, files: [...files].sort(), odd: [...odd] };
}

/** True when a place is on the list. "*.name" on the list covers every name under it. */
export const listed = (h: string, list: string[]): boolean => list.some((l) => l === h || (l.startsWith('*.') && h.endsWith(l.slice(1)) && !h.includes('/')));

/** The parts of a policy that differ, in words. */
function policyDiff(was: string, is: string): string {
  const parts = (s: string) => new Map(s.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map((d) => [d[0]!, d.slice(1)] as const));
  const a = parts(was), b = parts(is), out: string[] = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(k), y = b.get(k);
    if (!y) out.push(`${k} is gone`);
    else if (!x) out.push(`${k} is new`);
    else {
      const more = y.filter((v) => !x.includes(v)), less = x.filter((v) => !y.includes(v));
      if (more.length) out.push(`${k} adds ${more.join(' ')}`);
      if (less.length) out.push(`${k} no longer has ${less.join(' ')}`);
    }
  }
  return out.join(', ') || 'the same words in another order';
}

export interface FileRead { sha: string; /** its Last-Modified header, in ms */ modified: number | null }
/** Compares one read with the last good one. `causes` is empty when the page is as expected; `snapshot` is what to keep. */
export function comparePaymentPage(read: PageRead, files: Record<string, FileRead>, o: { version: string; now: string; allowed: string[]; last: PageSnapshot | null }): { causes: string[]; snapshot: PageSnapshot } {
  const { last } = o, causes: string[] = [], same = last?.version === o.version;
  const how = same ? 'without a release' : last ? `with version ${o.version.slice(0, 12)}` : 'on the first read';
  for (const h of HEADERS) {
    const was = last?.headers[h], is = read.headers[h];
    if (is === undefined) { if (last ? was !== undefined : NEEDED.includes(h)) causes.push(`the ${h} header is missing`); }
    else if (was !== undefined && was !== is) causes.push(`the ${h} header changed ${how}${h === 'content-security-policy' ? `: ${policyDiff(was, is)}` : ''}`);
  }
  if (!last && read.headers['content-security-policy'] && !/script-src [^;]*'nonce'/.test(read.headers['content-security-policy'])) causes.push('the content-security-policy header lets scripts run without a key');
  for (const h of read.hosts) if (!listed(h, o.allowed)) causes.push(`a script may come from ${h.slice(0, 80)}, which is not on the list`);
  for (const x of read.odd) if (!last?.odd.includes(x)) causes.push(x);
  if (same) {
    for (const [sha, n] of Object.entries(read.inline)) if (!(sha in last.inline)) causes.push(`a script in the page that is not on the list (${n} characters, ${sha.slice(0, 12)})`);
    for (const [f, x] of Object.entries(files)) {
      const was = last.files[f];
      if (was !== undefined ? was !== x.sha : !(x.modified !== null && x.modified <= Date.parse(last.at))) causes.push(`${was !== undefined ? 'a script file changed' : 'a new script file'} without a release: ${f}`);
      // a file that is new here but older than the version came with it: a switch in Settings (cookie notice, game) shows it now
    }
  }
  const shas = Object.fromEntries(Object.entries(files).map(([f, x]) => [f, x.sha]));
  return { causes, snapshot: {
    version: o.version, at: same ? last.at : o.now, headers: read.headers, hosts: read.hosts, odd: read.odd,
    // parts of one version come and go with its settings, so what was seen stays known until the next version
    inline: same ? { ...last.inline, ...read.inline } : read.inline, files: same ? { ...last.files, ...shas } : shas
  } };
}
