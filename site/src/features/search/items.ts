import type { Item } from '@kit/search/rank.ts';

// The public search list for almash.ca (kit search): pages, companies, open roles and the staff door. Pure, so a unit
// test can check it; the route (api/search/index) feeds it the live lists. The browser ranks it.
export const GROUPS = { portals: 'Sign in', pages: 'Pages', companies: 'Companies', careers: 'Jobs' };

export interface Source {
  pages: Array<{ path: string; title: string; group: 'main' | 'brands' | 'careers' }>;
  brands: Array<{ id: string; name: string; summary: string | null; what: string[] }>;
}

// words a page answers to besides its title
const WORDS: Record<string, string> = { '/careers': 'jobs hiring work apply roles vacancies', '/contact': 'email phone enquiry message reach', '/brands': 'companies businesses portfolio',
  '/about': 'story team who we are', '/': 'home' };
const STAFF: Item = { t: 'Staff sign in', s: 'For Almash staff', h: '/staff', g: 'portals', w: 'login log in portal hub staff' };
const EXTRA: Item[] = [
  { t: 'Questions and answers', s: 'Common questions', h: '/faq', g: 'pages', w: 'faq help support' },
  { t: 'Help for visitors', h: '/help', g: 'pages', w: 'support how to' },
  { t: 'Privacy', s: 'How we handle your details', h: '/privacy', g: 'pages', w: 'data policy' },
  { t: 'Terms', s: 'Terms of use', h: '/terms', g: 'pages', w: 'legal conditions' }
];

export function searchItems(src: Source): Item[] {
  const out: Item[] = [STAFF, ...EXTRA];
  const seen = new Set(out.map((i) => i.h));
  for (const p of src.pages) {
    if (p.group === 'brands' || seen.has(p.path)) continue;   // companies come from the company list below
    seen.add(p.path);
    if (p.group === 'main') out.push({ t: p.title, h: p.path, g: 'pages', ...(WORDS[p.path] ? { w: WORDS[p.path] } : {}) });
    else if (p.group === 'careers') out.push({ t: p.title, s: 'Open role', h: p.path, g: 'careers', w: 'job apply work' });
  }
  for (const b of src.brands) {
    const h = `/brands/${b.id}`;
    if (seen.has(h)) continue;
    seen.add(h);
    out.push({ t: b.name, s: b.summary ?? undefined, h, g: 'companies', w: b.what.join(' ') });
  }
  return out;
}
