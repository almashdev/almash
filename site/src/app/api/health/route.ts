import { NextResponse } from 'next/server';
import { checkSchema } from '@kit/platform/schema.ts';
import { call } from '@/server/db';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

// {ok, biz, version, schema, db_schema}: schema behind db_schema means "waiting for this deploy", ahead means a failed
// migration. No secrets, no counts.
export const dynamic = 'force-dynamic';
export async function GET() {
  let db: number | null = null;
  try { db = await call<number>('db_schema'); } catch { /* reported as not ok */ }
  const pad = (n: number) => String(n).padStart(4, '0');
  const check = checkSchema(Number(SCHEMA_MARKER), db);
  return NextResponse.json({ ok: check.ok, biz: 'almash', version: process.env.APP_VERSION ?? 'dev', schema: SCHEMA_MARKER, db_schema: db === null ? null : pad(db), contract: 'v1', time: new Date().toISOString(),
    ...(check.ok ? {} : { note: check.message }) }, { status: db === null ? 503 : 200, headers: { 'cache-control': 'no-store' } });
}
