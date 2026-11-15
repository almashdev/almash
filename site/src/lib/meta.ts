import type { Metadata } from 'next';
import { pageMeta, type MetaInput } from '@kit/seo/meta.ts';
import { SITE } from './site';

/** Page metadata from the kit: canonical, Open Graph, Twitter, and the share image drawn from the title. */
export const meta = (o: MetaInput): Metadata => pageMeta(SITE, { image: `/og?title=${encodeURIComponent(o.title)}`, ...o }) as Metadata;
