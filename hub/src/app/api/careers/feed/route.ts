import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';

// The open roles, for almash.ca (read every five minutes on the private network; almash.ca publishes the public feed
// at /api/careers/roles for the business sites). Public facts only: no candidate data.
export const dynamic = 'force-dynamic';
export async function GET() {
  const data = await call('careers_feed');
  return NextResponse.json({ data, next_cursor: null, as_of: new Date().toISOString() }, { headers: { 'cache-control': 'public, max-age=60' } });
}
