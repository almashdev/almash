import type { MetadataRoute } from 'next';

// The hub as an app on a phone or a computer ("Add to Home Screen"): it opens on Today, and its icon carries the count
// of what waits (components/Nav.tsx). No offline copy is kept on the device: the pages hold customers' details.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/today', name: 'Almash hub', short_name: 'Almash', start_url: '/today', scope: '/', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    shortcuts: [{ name: 'Inbox', url: '/inbox' }, { name: 'To-dos', url: '/todos' }, { name: 'Leads', url: '/leads' }]
  };
}
