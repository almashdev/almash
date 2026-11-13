import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

// Section 4: {ok, biz, version, schema, db_schema}. schema < db_schema: waiting for this deploy; schema > db_schema: a
// failed migration (fails the deploy).
export const dynamic = 'force-dynamic';
export async function GET() {
  let db: number | null = null;
  try { db = await call<number>('db_schema'); } catch { /* reported as not ok */ }
  const schema = Number(SCHEMA_MARKER);
  return NextResponse.json({ ok: db !== null && schema <= db, biz: 'hub', version: process.env.APP_VERSION ?? 'dev', schema, db_schema: db, contract: 'v1', time: new Date().toISOString() },
    { status: db === null ? 503 : 200, headers: { 'cache-control': 'no-store' } });
}
