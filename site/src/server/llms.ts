import 'server-only';
import type { EntityFacts } from '@kit/seo/llms.ts';
import { env } from './env';
import { indexablePages } from './pages';
import { brands, publicSettings } from './settings';

/** The facts AI assistants read, from the same settings and lists the pages use. */
export async function entityFacts(): Promise<EntityFacts> {
  const [s, list, pages] = await Promise.all([publicSettings(), brands(), indexablePages()]);
  return {
    name: s.company_name, url: env.origin(), summary: 'Almash is a Toronto portfolio of companies across services, commerce and technology, each built around real demand and systems that scale.',
    phone: s.contact_phone || null, email: s.contact_email || null, address: s.mailing_address || s.company_location,
    facts: [['Founded', '2016'], ['Companies', list.map((b) => b.name).join(', ')]],
    sections: [
      { title: 'Almash', links: pages.filter((p) => p.group === 'main' && p.path !== '/').map((p) => ({ name: p.title, path: p.path })) },
      { title: 'Companies', links: list.map((b) => ({ name: b.name, path: `/brands/${b.id}`, note: b.summary ?? undefined })) },
      { title: 'Open roles', links: pages.filter((p) => p.group === 'careers').map((p) => ({ name: p.title, path: p.path })) }
    ]
  };
}
