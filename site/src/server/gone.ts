import 'server-only';
import { call } from './db';

// The slugs of roles that are no longer open, read at most every five seconds (one small read, only for careers addresses). A failed read keeps the last list.
// (kept on globalThis: the proxy and the routes are separate bundles in one process)
const g = globalThis as unknown as { __gone?: { at: number; slugs: Set<string> } };
const state = () => (g.__gone ??= { at: 0, slugs: new Set<string>() });
/** After a careers sync the next request reads the list again. */
export const forgetGone = () => { state().at = 0; };
export async function goneRole(slug: string): Promise<boolean> {
  if (!slug || slug === 'gone') return false;
  const seen = state();
  if (Date.now() - seen.at > 5_000) {
    seen.at = Date.now();
    try { seen.slugs = new Set((await call<{ gone: string[] }>('careers_roles')).gone); } catch { /* keep the last list */ }
  }
  return seen.slugs.has(slug);
}
