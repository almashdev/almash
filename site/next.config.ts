import type { NextConfig } from 'next';
import path from 'node:path';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// The Node server in its own container on the Almash server, behind Caddy (owner rule 2026-11-13: no Vercel, no Workers).
// Every response says which schema it was built for. Private trees are never indexed.
const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  // the shared kit (packages/kit, same repository) is compiled from source, so the build root is the repository:
  // the standalone server lands at .next/standalone/site/server.js
  experimental: { externalDir: true },
  turbopack: { root: path.join(import.meta.dirname, '..') },
  outputFileTracingRoot: path.join(import.meta.dirname, '..'),
  serverExternalPackages: ['postgres'],
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return [
      { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
      { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' }
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }] },
      ...['/staff', '/sso', '/api', '/internal', '/unsubscribe', '/confirm'].flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }])
    ];
  },
  // the old site served each brand at /<slug>; those addresses now open the real brand page
  async redirects() {
    return ['cleanguys', 'zillions', 'almash-auto', 'tokenrocket', 'adrunners', 'piggybank'].map((s) => ({ source: `/${s}`, destination: `/brands/${s}`, permanent: true }))
      .concat([{ source: '/ejar', destination: '/brands/ajar', permanent: true }, { source: '/buybackprogram', destination: '/brands/buyback', permanent: true }]);
  }
};
export default config;
