import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { signer } from '@/lib/server/keys';

// The SSO public keys (6.4): live keys and those retired less than 24 hours ago. Cached 5 minutes by callers.
export const dynamic = 'force-dynamic';
export async function GET() {
  await signer();            // the first request on an empty database makes the first key
  return NextResponse.json(await call('jwks'), { headers: { 'cache-control': 'public, max-age=300' } });
}
