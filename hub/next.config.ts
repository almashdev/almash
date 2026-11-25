import type { NextConfig } from 'next';
import path from 'node:path';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Standalone build in its own container (D1); every response says which schema it was built for (section 4).
const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  // the shared kit (packages/kit, same repository) is compiled from source
  // (so the build root is the repository and the standalone server is .next/standalone/hub/server.js)
  experimental: { externalDir: true },
  // livekit-client (kit calls) is installed here; the kit's call adapter, compiled from packages/kit, resolves it here
  turbopack: { root: path.join(import.meta.dirname, '..'), resolveAlias: { 'livekit-client': './node_modules/livekit-client' } },
  outputFileTracingRoot: path.join(import.meta.dirname, '..'),
  // the portal's front door: a real 307 before routing (a redirect() in a page under the portal's loading skeleton
  // streams as a 200 meta refresh; docs/almash-port/design-rules-reels.md, HTTP status)
  async redirects() {
    return [{ source: '/', destination: '/today', permanent: false }];
  },
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] }];
  }
};
export default config;
