import { createVisitRoute } from '@kit/live-map/beacon.ts';
import { call } from '@/server/db';
import { visitorKey } from '@/server/request';
import { sessionCookie } from '@/server/session';

// The live map's sign of life (kit live-map): who is on the site now, which the hub counts with the other businesses
// (REQ-144). Bots, staff and private pages are left out.
export const dynamic = 'force-dynamic';
const visit = createVisitRoute({
  rpc: async <T,>(_: string, a: Record<string, unknown>) => call<T>('visit_seen', a.p as Record<string, unknown>),
  visitor: (req) => visitorKey(req.headers),
  staff: (req) => (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => c.startsWith(`${sessionCookie()}=`))
});

// A browser that says not to be tracked is not counted, whatever its script did.
export async function POST(req: Request): Promise<Response> {
  if (req.headers.get('dnt') === '1' || req.headers.get('sec-gpc') === '1') return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  return visit(req);
}
