// When the database is busy the map keeps the last good answer (STALE_MS) instead of going empty. Never for a refusal: "you do
// not have access" is shown as it is.
import { STALE_MS } from './config.ts';

/** The database's refusals: 42501 (no access) and 22023 (a bad question), or the kit's words for them. */
export function isRefusal(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === '42501' || code === '22023') return true;
  return /access|administrators|second step|two-step|not allowed/i.test(e instanceof Error ? e.message : '');
}
export function staleKeeper<T>(now: () => number = Date.now, refused: (e: unknown) => boolean = isRefusal) {
  const kept = new Map<string, { at: number; data: T }>();
  return {
    remember(key: string, data: T) { kept.set(key, { at: now(), data }); if (kept.size > 50) kept.delete(kept.keys().next().value!); },
    /** The kept answer for a failed read, or null: none, too old, or the failure was a refusal. */
    fallback(key: string, error: unknown): T | null {
      if (refused(error)) return null;
      const k = kept.get(key);
      return k && now() - k.at < STALE_MS ? k.data : null;
    }
  };
}
