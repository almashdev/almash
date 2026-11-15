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
  turbopack: { root: path.join(import.meta.dirname, '..') },
  outputFileTracingRoot: path.join(import.meta.dirname, '..'),
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] }];
  }
};
export default config;
