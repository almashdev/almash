// The one module that talks to the database driver (spec 3.4: "the database driver is imported in one module only",
// lint-enforced in each repo). The kit does not import a driver itself: a business hands `createRepo()` a small SqlClient
// (the `postgres` package adapter is in ./postgres.ts) and everything else goes through it.
import { friendlyDbError } from './friendly.ts';

export interface SqlClient {
  /** Run one parameterised statement ($1, $2...) and return its rows. */
  query<T = Record<string, unknown>>(text: string, params?: readonly unknown[]): Promise<T[]>;
  /** Run several statements in one transaction as the callback's client. */
  transaction?<R>(fn: (tx: SqlClient) => Promise<R>): Promise<R>;
}

export class DbError extends Error {
  readonly code: string | undefined;
  readonly hint: string | undefined;
  constructor(message: string, code?: string, hint?: string) { super(message); this.name = 'DbError'; this.code = code; this.hint = hint; }
}

/** A value that must reach SQL as jsonb whatever its shape (an array would otherwise go as a Postgres array). */
export class Jsonb { readonly value: unknown; constructor(value: unknown) { this.value = value; } }
export const jsonb = (value: unknown): Jsonb => new Jsonb(value);
const isJson = (v: unknown): boolean => v instanceof Jsonb
  || (v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v) && !ArrayBuffer.isView(v));

/** Call a SQL function by name with named arguments, as PostgREST would: `select schema.fn(p_a => $1, ...)`.
 *  A plain object (or `jsonb(value)`, for an array) is sent as JSON TEXT and cast `::text::jsonb`. A bare `::jsonb`
 *  parameter is described to the driver as jsonb, the driver then JSON-encodes the already encoded string a second
 *  time, and the function receives a jsonb string instead of an object (the bug before kit 0.1.2). */
export function callSql(schema: string, fn: string, args: Record<string, unknown>): { text: string; params: unknown[] } {
  if (!/^[a-z_][a-z0-9_]*$/.test(schema) || !/^[a-z_][a-z0-9_]*$/.test(fn)) throw new DbError('Bad function name.');
  const keys = Object.keys(args);
  for (const k of keys) if (!/^[a-z_][a-z0-9_]*$/.test(k)) throw new DbError('Bad argument name.');
  const params = keys.map((k) => { const v = args[k]; return isJson(v) ? JSON.stringify(v instanceof Jsonb ? v.value ?? null : v) : v; });
  const list = keys.map((k, i) => `${k} => $${i + 1}${isJson(args[k]) ? '::text::jsonb' : ''}`).join(', ');
  return { text: `select ${schema}.${fn}(${list}) as r`, params };
}

export interface Repo {
  sql: SqlClient;
  /** `select app.fn(...)`: a function's single result. */
  rpc<T = unknown>(fn: string, args?: Record<string, unknown>, opts?: { schema?: string; context?: Record<string, unknown> }): Promise<T>;
}

export function createRepo(sql: SqlClient, defaults: { schema?: string } = {}): Repo {
  return {
    sql,
    async rpc<T>(fn: string, args: Record<string, unknown> = {}, opts: { schema?: string; context?: Record<string, unknown> } = {}): Promise<T> {
      const { text, params } = callSql(opts.schema ?? defaults.schema ?? 'app', fn, args);
      try {
        const rows = await sql.query<{ r: T }>(text, params);
        return rows[0]?.r as T;
      } catch (e) {
        const f = friendlyDbError(e as { message?: unknown; code?: unknown }, { fn, ...opts.context });
        if (f === e) throw new DbError(String((e as Error).message ?? e), String((e as { code?: unknown }).code ?? ''));
        throw new DbError((f as Error).message, 'friendly');
      }
    }
  };
}

// ------------------------------------------------------------------ shared reads
// Site-wide public reads (settings, facts, footer links, sitemap lists) are the same for every visitor: each instance
// keeps one for SHARED_TTL_MS, shares one call among concurrent requests, and serves the last good answer for up to a
// day when the database errors or is busy. A crawl then cannot make the database fall over.
export const SHARED_TTL_MS = 5 * 60_000;
export const SHARED_STALE_MS = 24 * 3600_000;
interface Shared { at: number; must?: boolean; value?: unknown; pending?: Promise<unknown> }
// on globalThis: a Next build can hold this module more than once, and a save in one copy must reach the reads of the others
const held = ((globalThis as Record<symbol, unknown>)[Symbol.for('almash.kit.shared')] ??= { reads: new Map<string, Shared>(), version: 0 }) as { reads: Map<string, Shared>; version: number };
const shared = held.reads;
export async function sharedRead<T = unknown>(key: string, load: () => Promise<T>, now = Date.now()): Promise<T> {
  const e = shared.get(key);
  const has = e !== undefined && 'value' in e, ready = has && !e.must;
  if (ready && now - e.at < SHARED_TTL_MS) return e.value as T;
  if (e?.pending) return (ready ? e.value : e.pending) as T;
  const entry: Shared = e ?? { at: 0 };
  const p: Promise<T> = load().then(
    // a save came in while this was loading: its answer goes to who asked, and the next read loads again
    (v) => { if (entry.pending === p) { entry.at = Date.now(); entry.value = v; entry.must = false; entry.pending = undefined; } return v; },
    (err) => {
      if (entry.pending === p) {
        entry.pending = undefined;
        // the database is down right after a save: the last good answer serves everyone while each read tries again behind it
        if (entry.must && 'value' in entry) { entry.must = false; entry.at = Math.min(entry.at, Date.now() - SHARED_TTL_MS); }
      }
      if ('value' in entry && Date.now() - entry.at < SHARED_STALE_MS) return entry.value as T;
      if (!('value' in entry) && !entry.pending) shared.delete(key);
      throw err;
    }
  );
  entry.pending = p;
  if (ready) p.catch(() => {});
  shared.set(key, entry);
  if (shared.size > 2000) shared.delete(shared.keys().next().value as string);
  return (ready ? entry.value : p) as T;
}
/** An Admin saved something: every shared read asks the database again the next time (the last good answer still covers an
 *  error). createDoor calls it after each write; a business with its own door function calls it there. */
export function clearSharedReads(): void {
  held.version++;
  for (const e of shared.values()) { e.must = true; e.pending = undefined; }
}
/** Goes up with each clearSharedReads: a business's own cache keeps the number it loaded at and loads again when it changed. */
export const sharedVersion = (): number => held.version;
