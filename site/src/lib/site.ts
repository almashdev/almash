import type { SiteSeo } from '@kit/seo/config.ts';

// The one SEO configuration of almash.ca. Every page, the sitemap, robots.txt and the checks read it.
export const SITE_ORIGIN = (process.env.SITE_ORIGIN ?? 'https://almash.ca').replace(/\/+$/, '');
export const SITE: SiteSeo = {
  origin: SITE_ORIGIN,
  name: 'Almash',
  titleSuffix: ' | Almash',
  locale: 'en-CA',
  defaultImage: '/og?title=Almash',
  logo: '/logo.png'
};
export const TEMPLATE_EPOCH = Date.UTC(2026, 10, 13);
