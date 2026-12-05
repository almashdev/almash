import 'server-only';
import { runGscSyncNow, type GscConfig } from '@kit/seo/gsc-google.ts';
import { env } from '@/server/env';

// Google Search Console (kit runGscSync over fetch).
export const gscConfig = (): GscConfig => ({
  keys: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET } : null,
  origin: env.origin(), callbackUrl: `${env.origin()}/staff/seo/callback`, inspectRoom: 40
});

export const gscSync = (db: { begin(): Promise<{ due: boolean }>; finish(p: Record<string, unknown>): Promise<unknown> }): ReturnType<typeof runGscSyncNow> => runGscSyncNow(gscConfig(), db);
