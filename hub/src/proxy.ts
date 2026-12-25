import { NextResponse, type NextRequest } from 'next/server';
import { backTo } from '@/lib/ui/links';

// Before every page and route (10.6): a nonce CSP, frame-ancestors none, HSTS, nosniff; the cross-site write guard
// (a POST, PUT, PATCH or DELETE from another origin is refused; /internal/ is signed and checks its own signature).
export function proxy(req: NextRequest) {
  const method = req.method.toUpperCase();
  const internal = req.nextUrl.pathname.startsWith('/internal/');
  if (!internal && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = req.headers.get('origin');
    const site = req.headers.get('sec-fetch-site');
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    const sameOrigin = origin ? (() => { try { return new URL(origin).host === host; } catch { return false; } })() : site === 'same-origin' || site === null;
    if (!sameOrigin || (site && site !== 'same-origin' && site !== 'none')) return new NextResponse('Cross-site request refused.', { status: 403 });
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  // 0011: the browser phone (Twilio's Voice SDK, self-hosted under /vendor) on portal pages: signalling on wss://*.twilio.com,
  // call insights on eventgw, the ringing tones on sdk.twilio.com; the microphone for this origin only. Sign-in and the
  // API keep the closed policy.
  const p = req.nextUrl.pathname;
  // the customer's pages under /id (0033) and an applicant's page (0036) keep it too
  const voice = !(p === '/id' || p.startsWith('/id/') || p.startsWith('/careers/') || p.startsWith('/sign-in') || p.startsWith('/sso') || p.startsWith('/api/') || p.startsWith('/internal/') || p.startsWith('/no-access'));
  // 0017: the in-site call pages (the staff meeting, interviews, a candidate's link) reach the shared Almash LiveKit (its
  // wss address only when configured) and may open the camera and share the screen; every other page keeps them closed.
  const callPage = p.startsWith('/meeting/live') || p.startsWith('/hiring/interview/') || p.startsWith('/meet/i/');
  const lk = callPage && /^wss:\/\/[a-z0-9.-]+(:\d+)?$/i.test(process.env.LIVEKIT_URL ?? '') ? ` ${process.env.LIVEKIT_URL} ${process.env.LIVEKIT_URL!.replace(/^wss:/, 'https:')}` : '';
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`, `style-src 'self' 'unsafe-inline'`,
    "worker-src 'self'", "img-src 'self' data: blob:", "font-src 'self'", `connect-src 'self'${voice ? ' wss://*.twilio.com https://eventgw.twilio.com https://sdk.twilio.com' : ''}${lk}`,
    `media-src 'self'${voice ? ' https://sdk.twilio.com' : ''}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
  ].join('; ');
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('x-hub-path', backTo(req.nextUrl.pathname, req.nextUrl.searchParams));   // where sign-in returns to (always set here, never taken from the browser)
  h.set('content-security-policy', csp);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  res.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  res.headers.set('x-content-type-options', 'nosniff');
  res.headers.set('referrer-policy', 'same-origin');
  res.headers.set('permissions-policy', `camera=${callPage ? '(self)' : '()'}, microphone=${voice ? '(self)' : '()'}, display-capture=${callPage ? '(self)' : '()'}, geolocation=()`);
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|live-map/|favicon.ico).*)'] };
