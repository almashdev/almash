import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { render } from "../guides/markdown.js";
import { article, breadcrumbs, graph, jsonLdScript, pageMeta } from "../seo/index.js";
const day = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));
export const bylineOf = (cfg, p) => cfg.personas.find((x) => x.id === p.personaId)?.byline ?? `The ${cfg.brandName} team`;
export function indexMeta(seo, cfg) {
    return pageMeta(seo, { title: `Notes from ${cfg.brandName}`, rawTitle: true, description: `How ${cfg.brandName} works, written by the people who run it: the steps, the rules and the small details behind them.`, path: cfg.basePath });
}
export function postMeta(seo, cfg, p) {
    return pageMeta(seo, { title: p.title, description: p.description, path: `${cfg.basePath}/${p.slug}`, type: 'article', rawTitle: true, published: p.publishedAt ?? undefined, modified: p.updatedAt });
}
export function BlogIndex({ cfg, posts, seo }) {
    const ld = seo ? graph([breadcrumbs(seo, [['Home', '/'], ['Notes']], cfg.basePath)]) : null;
    return (_jsx("div", { className: "bl bl--index", children: _jsxs("div", { className: "bl__wrap", children: [ld && _jsx("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: jsonLdScript(ld) } }), _jsxs("h1", { className: "bl__h1", children: ["Notes from ", cfg.brandName] }), _jsx("ul", { className: "bl__list", children: posts.map((p) => (_jsxs("li", { className: "bl__item", children: [_jsx("h2", { className: "bl__title", children: _jsx("a", { href: `${cfg.basePath}/${p.slug}`, children: p.title }) }), _jsxs("p", { className: "bl__meta", children: [bylineOf(cfg, p), " \u00B7 ", _jsx("time", { dateTime: p.publishedAt ?? '', children: p.publishedAt ? day(p.publishedAt) : '' })] }), _jsx("p", { className: "bl__desc", children: p.description })] }, p.slug))) })] }) }));
}
export function BlogPostView({ seo, cfg, post }) {
    const html = render(post.bodyMd, { idPrefix: 'b' }).html;
    const path = `${cfg.basePath}/${post.slug}`;
    const ld = graph([
        breadcrumbs(seo, [['Home', '/'], ['Notes', cfg.basePath], [post.title]], path),
        { ...article(seo, { headline: post.title, path, description: post.description, published: post.publishedAt ?? post.updatedAt, modified: post.updatedAt, author: bylineOf(cfg, post) }), author: { '@type': 'Organization', name: bylineOf(cfg, post) } }
    ]);
    return (_jsx("div", { className: "bl bl--post", children: _jsxs("div", { className: "bl__wrap", children: [_jsx("script", { type: "application/ld+json", dangerouslySetInnerHTML: { __html: jsonLdScript(ld) } }), _jsx("h1", { className: "bl__h1", children: post.title }), _jsxs("p", { className: "bl__meta", children: [bylineOf(cfg, post), " \u00B7 ", _jsx("time", { dateTime: post.publishedAt ?? '', children: post.publishedAt ? day(post.publishedAt) : '' })] }), _jsx("article", { className: "bl__body", dangerouslySetInnerHTML: { __html: html } })] }) }));
}
