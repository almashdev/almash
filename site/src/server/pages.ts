import 'server-only';
import { countryBySlug } from '@/features/careers/countries';
import { gate, roleCountries } from '@/features/careers/roles';
import { careers, gateRules } from './careers';
import { brands } from './settings';

// The list of indexable pages: the sitemap, llms.txt and the checks all read this one list. A careers page is in it
// only when it passes the quality gate.
export interface PageRow { path: string; title: string; lastmod: string | null; group: 'main' | 'brands' | 'careers' }
export const FIXED: ReadonlyArray<[path: string, title: string]> = [['/', 'Almash'], ['/brands', 'Almash companies'], ['/about', 'About Almash'], ['/careers', 'Careers at Almash'], ['/contact', 'Contact Almash'], ['/faq', 'Questions about Almash'], ['/help', 'Help for visitors'], ['/privacy', 'Privacy at Almash'], ['/terms', 'Terms of use']];

export async function indexablePages(): Promise<PageRow[]> {
  const [list, c, rules] = await Promise.all([brands(), careers(), gateRules()]);
  const out: PageRow[] = FIXED.map(([path, title]) => ({ path, title, lastmod: null, group: 'main' }));
  for (const b of list) out.push({ path: `/brands/${b.id}`, title: b.name, lastmod: null, group: 'brands' });
  for (const r of c.roles) {
    if (gate(r, c.roles, undefined, rules).pass) out.push({ path: `/careers/${r.slug}`, title: r.title, lastmod: r.content_at ?? r.updated_at, group: 'careers' });
    for (const k of roleCountries(r)) if (countryBySlug(k.slug) && gate(r, c.roles, k, rules).pass) out.push({ path: `/careers/${r.slug}/${k.slug}`, title: `${r.title} in ${k.name}`, lastmod: r.content_at ?? r.updated_at, group: 'careers' });
  }
  return out;
}
