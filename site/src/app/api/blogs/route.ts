import { call } from '@/server/db';

// Kept from the existing site: brand sites read their published posts here until each has its own blog (plan R5).
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const brand = q.get('brand') ?? '', slug = q.get('slug');
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(brand)) return Response.json({ error: 'A brand is required.' }, { status: 400 });
  const posts = await call<unknown[]>('blog_posts', brand, slug && /^[a-z0-9-]{1,120}$/.test(slug) ? slug : null);
  return Response.json({ posts }, { headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } });
}
