import { urlset } from '@kit/seo/sitemap.ts';
import { TEMPLATE_EPOCH } from '@/lib/site';
import { env } from '@/server/env';
import { indexablePages } from '@/server/pages';

// Only indexable, canonical pages that answer 200. Careers pages are listed only when they pass the quality gate.
export const dynamic = 'force-dynamic';
export async function GET() {
  const pages = await indexablePages();
  return new Response(urlset(env.origin(), pages.map((p) => ({ path: p.path, lastmod: p.lastmod })), { epochMs: TEMPLATE_EPOCH }),
    { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
