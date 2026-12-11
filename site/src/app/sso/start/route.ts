import { NextResponse, type NextRequest } from 'next/server';
import { beginSignIn } from '@kit/sso/flow.ts';
import { env } from '@/server/env';
import { SLUG } from '@/server/session';

// Step 2 of staff sign-in: a state and nonce in a short cookie, then the hub's authorize page. `fresh=1` is a step-up
// (a money action): the hub asks for the second factor again.
export const dynamic = 'force-dynamic';
export function GET(req: NextRequest) {
  const f = beginSignIn({ slug: SLUG, hubPublicUrl: env.hubPublic(), next: req.nextUrl.searchParams.get('next'), fresh: req.nextUrl.searchParams.get('fresh') === '1' });
  const res = NextResponse.redirect(f.url, 303);
  res.headers.append('set-cookie', f.cookie);
  res.headers.set('cache-control', 'no-store');
  return res;
}
