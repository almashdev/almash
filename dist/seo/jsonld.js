import { abs } from "./config.js";
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));
const idOf = (c, frag) => `${abs(c, '/')}#${frag}`;
const address = (a) => clean({ '@type': 'PostalAddress', streetAddress: a.street, addressLocality: a.city, addressRegion: a.region, postalCode: a.postalCode, addressCountry: a.country });
export function organization(c, o = {}) {
    return clean({ '@type': 'Organization', '@id': idOf(c, 'organization'), name: c.name, url: abs(c, '/'), logo: c.logo ? abs(c, c.logo) : undefined,
        description: o.description, email: o.email, telephone: o.phone, address: o.address ? address(o.address) : undefined, foundingDate: o.foundingYear ? String(o.foundingYear) : undefined,
        sameAs: c.profiles });
}
/** A LocalBusiness (or a subtype such as `HomeAndConstructionBusiness`, `ProfessionalService`). The rating appears only with real reviews. */
export function localBusiness(c, o) {
    return clean({ '@type': o.type ?? 'LocalBusiness', '@id': idOf(c, 'business'), name: c.name, url: abs(c, '/'), description: o.description, image: abs(c, o.image ?? c.defaultImage),
        logo: c.logo ? abs(c, c.logo) : undefined, telephone: o.phone, email: o.email, priceRange: o.priceRange, address: address(o.address),
        geo: o.geo ? { '@type': 'GeoCoordinates', latitude: o.geo.lat, longitude: o.geo.lng } : undefined,
        openingHoursSpecification: o.hours?.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.opens, closes: h.closes })),
        areaServed: o.areaServed?.map((name) => ({ '@type': 'City', name })), sameAs: c.profiles,
        aggregateRating: o.rating && o.rating.count > 0 ? { '@type': 'AggregateRating', ratingValue: o.rating.average, reviewCount: o.rating.count, bestRating: 5, worstRating: 1 } : undefined });
}
export function website(c, o = {}) {
    return clean({ '@type': 'WebSite', '@id': idOf(c, 'website'), url: abs(c, '/'), name: c.name, inLanguage: c.locale, publisher: { '@id': idOf(c, 'organization') },
        potentialAction: o.searchPath ? { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: abs(c, `${o.searchPath}?q={search_term_string}`) }, 'query-input': 'required name=search_term_string' } : undefined });
}
export function product(c, o) {
    const url = abs(c, o.path);
    return clean({ '@type': 'Product', '@id': `${url}#product`, name: o.name, url, description: o.description, image: o.images?.map((i) => abs(c, i)), sku: o.sku, brand: o.brand ? { '@type': 'Brand', name: o.brand } : undefined,
        offers: o.priceCents !== undefined ? { '@type': 'Offer', url, price: (o.priceCents / 100).toFixed(2), priceCurrency: o.currency ?? 'CAD', availability: `https://schema.org/${o.inStock === false ? 'OutOfStock' : 'InStock'}`, seller: { '@id': idOf(c, 'organization') } } : undefined,
        aggregateRating: o.rating && o.rating.count > 0 ? { '@type': 'AggregateRating', ratingValue: o.rating.average, reviewCount: o.rating.count, bestRating: 5, worstRating: 1 } : undefined });
}
export function service(c, o) {
    const url = abs(c, o.path);
    return clean({ '@type': 'Service', '@id': `${url}#service`, name: o.name, url, description: o.description, serviceType: o.serviceType, image: o.image ? abs(c, o.image) : undefined,
        provider: { '@id': idOf(c, 'business') }, areaServed: o.areaServed?.map((name) => ({ '@type': 'City', name })),
        offers: o.fromPriceCents !== undefined ? { '@type': 'Offer', price: (o.fromPriceCents / 100).toFixed(2), priceCurrency: o.currency ?? 'CAD', url } : undefined });
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
export function faq(items) {
    const list = items.filter((q) => q.question.trim() && text(q.answer));
    return list.length ? { '@type': 'FAQPage', mainEntity: list.map((q) => ({ '@type': 'Question', name: q.question.trim(), acceptedAnswer: { '@type': 'Answer', text: text(q.answer) } })) } : null;
}
/** Breadcrumbs; the last item may omit its path (it is the current page). */
export function breadcrumbs(c, trail, currentPath) {
    return { '@type': 'BreadcrumbList', itemListElement: trail.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(c, href ?? currentPath) })) };
}
export function article(c, o) {
    const url = abs(c, o.path);
    return clean({ '@type': 'Article', '@id': `${url}#article`, headline: o.headline.slice(0, 110), description: o.description, image: abs(c, o.image ?? c.defaultImage), mainEntityOfPage: url,
        datePublished: o.published, dateModified: o.modified ?? o.published, inLanguage: c.locale,
        author: { '@type': 'Person', name: o.author, url: o.authorUrl }, publisher: { '@id': idOf(c, 'organization') } });
}
/** schema.org Reviews of real reviews, only at `minCount` or more, never self-serving ratings. */
export function reviews(items, opts = {}) {
    if (items.length < (opts.minCount ?? 3))
        return null;
    const avg = Math.round((items.reduce((s, r) => s + r.rating, 0) / items.length) * 10) / 10;
    return { aggregateRating: { '@type': 'AggregateRating', ratingValue: avg, reviewCount: items.length, bestRating: 5, worstRating: 1 },
        review: items.slice(0, 5).map((r) => clean({ '@type': 'Review', author: { '@type': 'Person', name: r.name ?? 'Customer' }, datePublished: r.date.slice(0, 10), reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 }, reviewBody: r.body ?? undefined, publisher: r.source ? { '@type': 'Organization', name: r.source } : undefined })) };
}
export const graph = (nodes) => ({ '@context': 'https://schema.org', '@graph': nodes.filter((n) => !!n) });
/** JSON for a script tag: '<' is escaped so text cannot close the tag. */
export const jsonLdScript = (g) => JSON.stringify(g).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, '');
