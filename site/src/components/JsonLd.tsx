import { breadcrumbs, graph, jsonLdScript, organization, website, type Node, type Trail } from '@kit/seo/jsonld.ts';
import { SITE } from '@/lib/site';

// One JSON-LD script per page: Organization and WebSite always, the breadcrumb on inner pages, then the page's own nodes.
export function JsonLd({ path, trail, nodes = [], description }: { path: string; trail?: Trail; nodes?: Array<Node | null>; description?: string }) {
  const g = graph([organization(SITE, { description: description ?? 'Almash is a portfolio of companies built around real demand, scalable systems and long-term brand value.', foundingYear: 2016, address: { city: 'Toronto', region: 'ON', country: 'CA' } }),
    website(SITE), trail ? breadcrumbs(SITE, trail, path) : null, ...nodes]);
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(g) }} />;
}
