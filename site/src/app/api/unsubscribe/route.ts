import { call } from '@/server/db';
import { readUnsub } from '@/server/unsub';

// One-click unsubscribe (RFC 8058): mail apps POST here with the signed token from the List-Unsubscribe header.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const email = readUnsub(new URL(req.url).searchParams.get('t'));
  if (!email) return new Response('This unsubscribe link is not valid.', { status: 400 });
  await call('unsubscribe', email);
  return new Response('You are unsubscribed from Almash email.', { status: 200, headers: { 'cache-control': 'no-store' } });
}
