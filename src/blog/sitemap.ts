// REQ-085: the blog's sitemap file (and its robots line): every published post, with its own date as lastmod. Not in any menu.
import { urlset } from '../seo/sitemap.ts';
import type { BlogConfig, Post } from './types.ts';

export function blogSitemap(cfg: BlogConfig, posts: readonly Post[]): string {
  const live = posts.filter((p) => p.status === 'published');
  return urlset(cfg.origin, [{ path: cfg.basePath, lastmod: live[0]?.updatedAt ?? null }, ...live.map((p) => ({ path: `${cfg.basePath}/${p.slug}`, lastmod: p.updatedAt }))]);
}
