import { NextResponse, type NextRequest } from 'next/server';
import { cspHeader, newNonce, securityHeaders } from '@kit/security/csp.ts';
import { CROSS_SITE_REFUSAL, crossSiteWriteRefused, unusedFrameworkPath, SIGNED_SENDER_PREFIXES } from '@kit/security/request-guard.ts';
import { BLOCKED_BOT } from '@kit/security/bot-shield.ts';
import { goneRole } from '@/server/gone';

// Before every page and route: a nonce content security policy, the security headers, the cross-site write guard and
// the scraper refusal. Routes that check their own sender (signed, bearer or an origin allow-list) pass the guard.
const SELF_CHECKED = [...SIGNED_SENDER_PREFIXES, '/api/contact', '/api/notify', '/api/tick'];

// What people see at the address of a role that is no longer open (410 tells search engines to drop it).
const GONE_PAGE = `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>This role is filled | Almash</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#0B0B0B;color:#F5F0EB;display:grid;place-items:center;min-height:100vh;padding:24px}main{max-width:34rem}a{color:#E8604F;font-weight:700}h1{font-size:2rem;margin:0 0 12px}</style></head>
<body><main><h1>This role is filled</h1><p>Thanks for looking. The role is no longer open. Other roles may be.</p><p><a href="/careers">See every open role at Almash</a></p></main></body></html>`;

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
  h.set('x-path', req.nextUrl.pathname); // the page asked for, set here (never taken from the request) for the academy gate
  h.set('content-security-policy', csp);
  // a role the hub paused or filled answers 410, for its own page and its country pages
  if (path.startsWith('/careers/') && (await goneRole(path.split('/')[2] ?? ''))) {
    return new NextResponse(GONE_PAGE, { status: 410, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
  }
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  for (const [k, v] of Object.entries(securityHeaders())) if (https || k !== 'Strict-Transport-Security') res.headers.set(k, v);
  return res;
}

export const config = { matcher: ['/((?!_next/static|favicon.ico|icon.svg).*)'] };
