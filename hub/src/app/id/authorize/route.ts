import { NextResponse, type NextRequest } from 'next/server';
import { authorizePath, authorizeQuery, readAuthorize, returnUrl } from '@/lib/auth/customer';
import { authorize, getBrand } from '@/lib/server/customer';
import { env } from '@/lib/server/env';

// A brand sends a customer here to sign in. They go back only to the brand's registered address (hub.business, never
// the request), with a 60 second single-use code and the brand's own state.
export const dynamic = 'force-dynamic';
const to = (url: string) => NextResponse.redirect(url, { status: 303, headers: { 'cache-control': 'no-store' } });
const say = (text: string, status: number) => new NextResponse(text, { status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
export async function GET(req: NextRequest) {
  const a = readAuthorize(req.nextUrl.searchParams);
  const brand = a && (await getBrand(a.biz));
  if (!a || !brand) return say('This sign-in link is not complete. Go back to the website you came from and try again.', 400);
  const r = await authorize(a, false);
  if (r.ok) return to(returnUrl(r.redirect, a.state, { code: r.code }));
  if (r.error === 'switched_off') return to(returnUrl(brand.redirect, a.state, { error: 'switched_off' }));
  if (r.error === 'sign_in') return to(`${env.publicUrl()}/id/sign-in?next=${encodeURIComponent(authorizePath(a))}`);
  if (r.error === 'agree') return to(`${env.publicUrl()}/id/continue?${authorizeQuery(a)}`);
  return say('Too many sign-ins in a minute. Wait a moment and try again.', 429);
}
