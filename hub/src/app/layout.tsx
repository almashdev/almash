import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './hub.css';

export const metadata: Metadata = { title: { default: 'Almash hub', template: '%s · Almash hub' }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
