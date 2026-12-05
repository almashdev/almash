import { searchItems } from '@/features/search/items';
import { indexablePages } from '@/server/pages';
import { brands } from '@/server/settings';

// The public search list (kit search): small, the same for everyone, no cookies. The browser ranks it.
export const dynamic = 'force-dynamic';
export async function GET() {
  const [pages, list] = await Promise.all([indexablePages(), brands()]);
  return Response.json({ items: searchItems({ pages, brands: list }) }, { headers: { 'cache-control': 'public, max-age=300' } });
}
