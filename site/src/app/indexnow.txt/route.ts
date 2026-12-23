import { call } from '@/server/db';

// The IndexNow key file: search engines read it to check a submission came from this site. Public by design (0027).
export const dynamic = 'force-dynamic';
export async function GET() {
  return new Response(await call<string>('indexnow_key'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' } });
}
