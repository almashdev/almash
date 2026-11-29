import { robotsTxt } from '@kit/seo/robots.ts';
import { env } from '@/server/env';

// Search and AI crawlers read every public page; portals, sign-in, the API and internal routes are closed to everyone.
export const dynamic = 'force-dynamic';
export function GET() {
  return new Response(robotsTxt({ origin: env.origin(), sitemaps: ['/sitemap.xml'], privatePaths: ['/staff', '/sso', '/api/', '/internal/', '/unsubscribe', '/confirm', '/sso-refused', '/careers/*/apply'], closed: env.closed() }),
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
