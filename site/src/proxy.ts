import { NextResponse, type NextRequest } from 'next/server';
import { cspHeader, newNonce, securityHeaders } from '@kit/security/csp.ts';
import { CROSS_SITE_REFUSAL, crossSiteWriteRefused, unusedFrameworkPath, SIGNED_SENDER_PREFIXES } from '@kit/security/request-guard.ts';
import { BLOCKED_BOT } from '@kit/security/bot-shield.ts';
import { goneRole } from '@/server/gone';

// Before every page and route: a nonce content security policy, the security headers, the cross-site write guard and
// the scraper refusal. Routes that check their own sender (signed, bearer or an origin allow-list) pass the guard.
const SELF_CHECKED = [...SIGNED_SENDER_PREFIXES, '/api/contact', '/api/notify', '/api/tick'];

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (unusedFrameworkPath(path)) return new NextResponse('Not found.', { status: 404 });
  const ua = req.headers.get('user-agent') ?? '';
  if (BLOCKED_BOT.test(ua) && path !== '/robots.txt') return new NextResponse('Not available.', { status: 403 });
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  if (crossSiteWriteRefused(req.method, `https://${host}${path}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'), SELF_CHECKED)) {
    return new NextResponse(CROSS_SITE_REFUSAL, { status: 403, headers: { 'cache-control': 'no-store' } });
  }
  const nonce = newNonce();
  const dev = process.env.NODE_ENV === 'development';
  const https = (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol.replace(':', '')) === 'https';
  let csp = cspHeader(nonce, { turnstile: true, upgrade: https });
  if (dev) csp = csp.replace("script-src 'self'", "script-src 'self' 'unsafe-eval'");
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('content-security-policy', csp);
  // a role the hub paused or filled answers 410, for its own page and its country pages
  const gone = path.startsWith('/careers/') && (await goneRole(path.split('/')[2] ?? ''));
  const res = gone ? NextResponse.rewrite(new URL('/careers/gone', req.url), { status: 410, request: { headers: h } }) : NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  for (const [k, v] of Object.entries(securityHeaders())) if (https || k !== 'Strict-Transport-Security') res.headers.set(k, v);
  return res;
}

export const config = { matcher: ['/((?!_next/static|favicon.ico|icon.svg).*)'] };
