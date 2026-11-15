import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { StaleGuard } from '@/lib/client-error/StaleGuard.tsx';
import './hub.css';

export const metadata: Metadata = { title: { default: 'Almash hub', template: '%s · Almash hub' }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><StaleGuard />{children}</body></html>;
}
