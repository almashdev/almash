import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { StaleGuard } from '@kit/client-error/StaleGuard.tsx';
import { connection } from 'next/server';
import '@fontsource-variable/dm-sans';
import '@fontsource/pacifico';
import '@kit/select/select.css';
import { SelectSearch } from '@kit/select/SelectSearch.tsx';
import './site.css';
import { SITE_ORIGIN } from '@/lib/site';
import { DomGuard } from '@/lib/client-error/DomGuard'
import { searchVerification } from '@kit/seo/verification.ts'

export const metadata: Metadata = { metadataBase: new URL(SITE_ORIGIN), verification: searchVerification(process.env), applicationName: 'Almash', icons: { icon: '/icon.svg' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0B0B0B' };

// Every page is rendered per request: the content security policy carries a fresh nonce each time.
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="en-CA">
      <head><DomGuard /></head>
      <body><StaleGuard />{children}<SelectSearch /></body>
    </html>
  );
}
