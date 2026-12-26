import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { StaleGuard } from '../../../packages/kit/src/client-error/StaleGuard.tsx';
import '../../../packages/kit/src/ui/pill.css';
import '../../../packages/kit/src/select/select.css';
import { SelectSearch } from '../../../packages/kit/src/select/SelectSearch.tsx';
import './hub.css';

export const metadata: Metadata = { title: { default: 'Almash hub', template: '%s · Almash hub' }, robots: { index: false, follow: false },
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' }, appleWebApp: { capable: true, title: 'Almash', statusBarStyle: 'default' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#0f1215' }] };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><StaleGuard />{children}<SelectSearch /></body></html>;
}
