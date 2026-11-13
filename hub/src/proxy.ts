import { NextResponse, type NextRequest } from 'next/server';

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
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`, `style-src 'self' 'unsafe-inline'`,
    "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
  ].join('; ');
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('content-security-policy', csp);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  res.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  res.headers.set('x-content-type-options', 'nosniff');
  res.headers.set('referrer-policy', 'same-origin');
  res.headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
