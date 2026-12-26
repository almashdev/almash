// Browser error reports (kit 0.1.7, from the reference platform's release 47): what kind each report is, so only a real
// crash of the site's own code alerts anyone, and the guard that keeps a page alive while the browser translates it.
// Pure and dependency free; unit tested in client-error.test.ts.

export type ClientErrorKind = 'network' | 'transition' | 'stale_build' | 'translation' | 'foreign' | 'crash';
export const CLIENT_ERROR_KINDS: readonly ClientErrorKind[] = ['network', 'transition', 'stale_build', 'translation', 'foreign', 'crash'];

const NETWORK = /Failed to fetch|NetworkError|network error|Load failed|The network connection was lost|ERR_NETWORK|AbortError|The user aborted|cancelled/i;
const TRANSITION = /Transition was aborted|skipTransition|ResizeObserver loop/i;
const STALE = /ChunkLoadError|Loading chunk|Failed to load chunk|Loading CSS chunk|Failed to find Server Action|Server Action .* was not found|dynamically imported module/i;
const TRANSLATION = /NotFoundError|removeChild|insertBefore|The object can not be found here/i;
const FOREIGN = /^Script error\.?$|MetaMask|chrome-extension:|moz-extension:|safari-web-extension:/i;

/** True when an error came from a script that is not the site's: another origin's file, or a stack with frames and none on the site. */
export function foreignError(origin: string, filename: string | null | undefined, stack: string | null | undefined): boolean {
  if (filename && /^[a-z-]+:\/\//i.test(filename) && !filename.startsWith(origin)) return true;
  const frames = (stack ?? '').split('\n').filter((l) => /:\d+:\d+\)?\s*$/.test(l));
  return frames.length > 0 && !frames.some((l) => l.includes(origin) || l.includes('/_next/'));
}

/** The kind of a browser error report. Only `crash` is worth an alert; the others are kept on record. */
export function clientErrorKind(o: { message?: string | null; stack?: string | null; filename?: string | null; origin?: string }): ClientErrorKind {
  let m = (o.message ?? '').trim();
  // a card form that failed always counts: a customer could not pay (payments/airwallex-browser.ts sends only real failures)
  if (m.startsWith('card form:')) return 'crash';
  // a phone app's report ("App 1.0.3 ios: ...", native-app/report-error.ts): its stack never names the site
  const app = /^App \S+ (ios|android): /.exec(m);
  if (app) { m = m.slice(app[0].length); o = { message: m }; }
  if (NETWORK.test(m)) return 'network';
  if (TRANSITION.test(m)) return 'transition';
  if (STALE.test(m)) return 'stale_build';
  if (TRANSLATION.test(m)) return 'translation';
  if (FOREIGN.test(m) || FOREIGN.test(o.filename ?? '')) return 'foreign';
  if (/Maximum call stack size exceeded/i.test(m)) return o.origin && foreignError(o.origin, o.filename, o.stack) ? 'foreign' : 'crash';
  if (o.origin && foreignError(o.origin, o.filename, o.stack)) return 'foreign';
  return 'crash';
}

/** What a thrown or rejected value that is not an Error is, in one line: its kind and its short fields (an Event's type and the tag and
 *  address, without the query, of the element that failed; a plain object's keys). "Unknown error" told nothing. */
export function describeThrown(e: unknown): string {
  if (e instanceof Error) return (e.message || e.name).slice(0, 300);
  if (typeof e === 'string') return e.slice(0, 300) || 'Empty string thrown';
  if (e === null || e === undefined) return `Non-error thrown: ${String(e)}`;
  if (typeof e !== 'object') return `Non-error thrown: ${typeof e} ${String(e).slice(0, 120)}`;
  const o = e as Record<string, unknown>;
  const kind = (o.constructor as { name?: string } | undefined)?.name || 'Object';
  const bits: string[] = [];
  for (const k of ['name', 'message', 'type', 'code', 'status', 'reason']) {
    const v = o[k];
    if (typeof v === 'string' || typeof v === 'number') bits.push(`${k}=${String(v).slice(0, 120)}`);
  }
  const t = o.target as { tagName?: unknown; src?: unknown; href?: unknown } | null | undefined;
  if (t && typeof t.tagName === 'string') {
    const at = typeof t.src === 'string' && t.src ? t.src : typeof t.href === 'string' ? t.href : '';
    bits.push(`target=${t.tagName.toLowerCase()}${at ? ' ' + at.split(/[?#]/)[0]!.slice(0, 160) : ''}`);
  }
  if (!bits.length) bits.push(`keys=${Object.keys(o).slice(0, 8).join(',') || 'none'}`);
  return `Non-error thrown: ${kind} ${bits.join(' ')}`;
}

/** The message with the part of the site that failed: "x is not a function at /_next/static/chunks/app/staff/page-1a2b.js:1:2345", the
 *  first line of the stack that is the site's own. The grouping of crashes (app.error_signature) leaves that address out. */
export function withPart(message: string, stack: string | null | undefined, origin: string): string {
  for (const l of (stack ?? '').split('\n')) {
    const m = /((?:https?:\/\/[^\s()]+?|\/_next\/[^\s()]+?):\d+:\d+)\)?\s*$/.exec(l);
    const at = m?.[1]?.startsWith(`${origin}/`) ? m[1].slice(origin.length) : m?.[1]?.startsWith('/_next/') ? m[1] : null;
    if (at) return `${message.slice(0, 480 - Math.min(at.length, 180))} at ${at.replace(/\?[^:]*/, '').slice(-180)}`;
  }
  return message.slice(0, 500);
}

/** Browser translation replaces React's text nodes with its own; React then removes or inserts beside a node that moved and
 *  the page throws NotFoundError. Inlined in <head> before React runs, this makes removeChild and insertBefore forgiving
 *  for such a node (React issue 11538). Installed once; each rescue is counted on window.__almashDomGuard. */
export const DOM_GUARD_SCRIPT = `(function(w){try{
var N=w.Node;if(typeof N!=='function'||!N.prototype||w.__almashDomGuard)return;w.__almashDomGuard={rescued:0};
var P=N.prototype,rc=P.removeChild,ib=P.insertBefore;
P.removeChild=function(c){if(c&&c.parentNode!==this){w.__almashDomGuard.rescued++;return c;}return rc.apply(this,arguments);};
P.insertBefore=function(n,r){if(r&&r.parentNode!==this){w.__almashDomGuard.rescued++;return ib.call(this,n,null);}return ib.apply(this,arguments);};
}catch(e){}})(window);`;
export * from './server.ts';
export * from './recover.ts';
