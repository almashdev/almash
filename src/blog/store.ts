// REQ-085: where posts are kept. The SQL template (sql/blog.sql.tmpl) makes app.blog_posts; a brand gives pgBlogStore its own
// query function. memoryStore is for tests and the seed check.
import type { BlogStore, Post, PostStatus } from './types.ts';

export type Query = (text: string, params: unknown[]) => Promise<Array<Record<string, unknown>>>;

const rowToPost = (r: Record<string, unknown>): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export function pgBlogStore(query: Query): BlogStore {
  return {
    async list(o) { return (await query('select * from app.blog_posts where ($1::text is null or status = $1) order by published_at desc nulls last, slug', [o?.status ?? null])).map(rowToPost); },
    async get(slug) { const r = await query('select * from app.blog_posts where slug = $1', [slug]); return r[0] ? rowToPost(r[0]) : null; },
    async save(p) {
      await query('select app.blog_save($1::jsonb)', [JSON.stringify({ slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: p.tags,
        status: p.status, links: p.links, published_at: p.publishedAt, source: p.source })]);
    }
  };
}

export function memoryStore(initial: Post[] = []): BlogStore {
  const m = new Map(initial.map((p) => [p.slug, p]));
  return {
    async list(o) { return [...m.values()].filter((p) => !o?.status || p.status === o.status).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')); },
    async get(s) { return m.get(s) ?? null; },
    async save(p) { m.set(p.slug, p); }
  };
}
