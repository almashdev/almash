import 'server-only';
import postgres from 'postgres';

// The one module that imports the database driver. The site's server role (alm_app, a member of service_role) has no
// table privileges: everything goes through functions in schema app, called here by name.
type Sql = ReturnType<typeof postgres>;
const g = globalThis as unknown as { __siteDb?: Sql };

function db(): Sql {
  if (!g.__siteDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    g.__siteDb = postgres(url, { max: Number(process.env.DB_POOL ?? 6), idle_timeout: 30, connect_timeout: 5, prepare: true, onnotice: () => undefined, connection: { application_name: 'almash-site' } });
  }
  return g.__siteDb;
}

const NAME = /^[a-z][a-z0-9_]{1,62}$/;
export type JsonArg = { readonly [k: string]: unknown } | readonly unknown[];
export type Arg = string | number | boolean | null | undefined | Date | Buffer | JsonArg;

/** select app.<fn>($1, ...). Parameters go untyped, so Postgres types them from the function's signature. */
export async function call<T = unknown>(fn: string, ...args: Arg[]): Promise<T> {
  if (!NAME.test(fn)) throw new Error(`bad function name: ${fn}`);
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await db().unsafe(`select app.${fn}(${ph}) as r`, args.map((a) => (a === undefined ? null : a)) as never[]);
  return (rows[0] as { r: T } | undefined)?.r as T;
}

/** select app.<fn>(name => $1, ...): named arguments, for the kit modules that call functions by parameter name (kit learn). */
export async function callNamed<T = unknown>(fn: string, args: Record<string, Arg> = {}): Promise<T> {
  if (!NAME.test(fn)) throw new Error(`bad function name: ${fn}`);
  const keys = Object.keys(args);
  for (const k of keys) if (!NAME.test(k)) throw new Error(`bad argument name: ${k}`);
  const ph = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  const rows = await db().unsafe(`select app.${fn}(${ph}) as r`, keys.map((k) => (args[k] === undefined ? null : args[k])) as never[]);
  return (rows[0] as { r: T } | undefined)?.r as T;
}

/** The database's refusal as a plain sentence (the functions raise with wording meant for people). */
export function dbMessage(e: unknown): string {
  const m = (e as { message?: string })?.message ?? '';
  const code = (e as { code?: string })?.code ?? '';
  if (['42501', '22023', 'P0002', '54000', '23P01', '0A000', '42883'].includes(code) && m) return m;
  if (code === '23505') return 'That already exists.';
  if (code === '23514') return 'A value is not in the allowed form.';
  return 'Something went wrong. Try again.';
}
export const dbCode = (e: unknown): string => (e as { code?: string })?.code ?? '';
