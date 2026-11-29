import postgres from 'postgres';

// The one module that imports the database driver (3.4, lint-enforced by src/lib/rules.test.ts). The hub's server role
// (hub_app) has no table privileges: everything goes through functions in schema app, called here by name.
type Sql = ReturnType<typeof postgres>;
let pool: Sql | null = null;

function db(): Sql {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    pool = postgres(url, {
      max: Number(process.env.DB_POOL ?? 10), idle_timeout: 30, connect_timeout: 5, prepare: true,
      connection: { application_name: 'hub-web' }
    });
  }
  return pool;
}

/** Close the pool (tests, scripts). */
export async function closeDb(): Promise<void> { const p = pool; pool = null; if (p) await p.end({ timeout: 5 }); }

const NAME = /^[a-z][a-z0-9_]{1,62}$/;
export type Arg = string | number | boolean | null | undefined | Buffer | Date | readonly string[] | JsonArg;
/** A jsonb argument: passed as the value itself (the driver serialises by the parameter type the server describes;
 *  a pre-stringified value would be stored as a JSON string, not an object). */
export type JsonArg = { readonly [k: string]: unknown } | readonly unknown[];

/** select app.<fn>($1, ...) as r. Parameters go untyped, so Postgres types them from the function's signature. */
export async function call<T = unknown>(fn: string, ...args: Arg[]): Promise<T> {
  if (!NAME.test(fn)) throw new Error(`bad function name: ${fn}`);
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await db().unsafe(`select app.${fn}(${ph}) as r`, args.map((a) => (a === undefined ? null : a)) as never[]);
  return (rows[0] as { r: T } | undefined)?.r as T;
}

/** A text[] argument. */
export const arr = (xs: readonly string[]): readonly string[] => [...xs];
/** A jsonb argument (an object or array; null becomes an empty object). */
export const json = (v: unknown): JsonArg => (v ?? {}) as JsonArg;

/** The database's refusal as a plain sentence (the functions raise with wording meant for people). */
export function dbMessage(e: unknown): string {
  const m = (e as { message?: string; code?: string })?.message ?? '';
  const code = (e as { code?: string })?.code ?? '';
  if (['42501', '22023', 'P0002', '23505', '23514', '23503'].includes(code) && m) {
    if (code === '23505') return 'That already exists.';
    if (code === '23514') return 'A value is not in the allowed form.';
    if (code === '23503') return 'That refers to something that does not exist.';
    return m;
  }
  return 'Something went wrong. Try again.';
}
