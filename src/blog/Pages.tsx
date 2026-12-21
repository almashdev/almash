// REQ-085: the pages of the quiet blog. Server components with no client code. The index and posts carry no links to other
// businesses except the ones inside a post's own sentences: no sidebar, no footer block, no "our other brands".
import type { ReactNode } from 'react';
import { render } from '../guides/markdown.ts';
import { article, breadcrumbs, graph, jsonLdScript, pageMeta, type SiteSeo } from '../seo/index.ts';
import type { BlogConfig, Post } from './types.ts';

const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));
export const bylineOf = (cfg: BlogConfig, p: Post) => cfg.personas.find((x) => x.id === p.personaId)?.byline ?? `The ${cfg.brandName} team`;

export function indexMeta(seo: SiteSeo, cfg: BlogConfig) {
  return pageMeta(seo, { title: `Notes from ${cfg.brandName}`, rawTitle: true, description: `How ${cfg.brandName} works, written by the people who run it: the steps, the rules and the small details behind them.`, path: cfg.basePath });
}
export function postMeta(seo: SiteSeo, cfg: BlogConfig, p: Post) {
  return pageMeta(seo, { title: p.title, description: p.description, path: `${cfg.basePath}/${p.slug}`, type: 'article', rawTitle: true, published: p.publishedAt ?? undefined, modified: p.updatedAt });
}

export function BlogIndex({ cfg, posts, seo }: { cfg: BlogConfig; posts: readonly Post[]; seo?: SiteSeo }): ReactNode {
  const ld = seo ? graph([breadcrumbs(seo, [['Home', '/'], ['Notes']], cfg.basePath)]) : null;
  return (
    <div className="bl bl--index"><div className="bl__wrap">
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />}
      <h1 className="bl__h1">Notes from {cfg.brandName}</h1>
      <ul className="bl__list">
        {posts.map((p) => (
          <li key={p.slug} className="bl__item">
            <h2 className="bl__title"><a href={`${cfg.basePath}/${p.slug}`}>{p.title}</a></h2>
            <p className="bl__meta">{bylineOf(cfg, p)} · <time dateTime={p.publishedAt ?? ''}>{p.publishedAt ? day(p.publishedAt) : ''}</time></p>
            <p className="bl__desc">{p.description}</p>
          </li>
        ))}
      </ul>
    </div></div>
  );
}

export function BlogPostView({ seo, cfg, post }: { seo: SiteSeo; cfg: BlogConfig; post: Post }): ReactNode {
  const html = render(post.bodyMd, { idPrefix: 'b' }).html;
  const path = `${cfg.basePath}/${post.slug}`;
  const ld = graph([
    breadcrumbs(seo, [['Home', '/'], ['Notes', cfg.basePath], [post.title]], path),
    { ...article(seo, { headline: post.title, path, description: post.description, published: post.publishedAt ?? post.updatedAt, modified: post.updatedAt, author: bylineOf(cfg, post) }), author: { '@type': 'Organization', name: bylineOf(cfg, post) } }
  ]);
  return (
    <div className="bl bl--post"><div className="bl__wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />
      <h1 className="bl__h1">{post.title}</h1>
      <p className="bl__meta">{bylineOf(cfg, post)} · <time dateTime={post.publishedAt ?? ''}>{post.publishedAt ? day(post.publishedAt) : ''}</time></p>
      <article className="bl__body" dangerouslySetInnerHTML={{ __html: html }} />
    </div></div>
  );
}
