import { ImageResponse } from 'next/og';
import { ogHandler } from '@kit/seo/og.ts';

// The share image, drawn from the page title in Almash's colours.
export const GET = ogHandler({ ImageResponse, brand: 'Almash', style: { background: '#0B0B0B', foreground: '#F5F0EB', accent: '#C0392B' } });
