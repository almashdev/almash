import { randomBytes } from 'node:crypto';
import { gscConsentUrl } from '@kit/seo/gsc-google.ts';
import { gscConfig } from '@/integrations/search';
import { currentStaff, SLUG } from '@/server/session';

export const dynamic = 'force-dynamic';
const STATE = `${SLUG}_gsc_state`;
// An Admin starts Google's consent screen. The state value is kept in a short-lived cookie and checked on the way back.
export async function POST() {
  const me = await currentStaff();
  const state = randomBytes(24).toString('base64url');
  const url = me && me.session.role === 'admin' ? gscConsentUrl(gscConfig(), state) : null;
  if (!url) return new Response(null, { status: 303, headers: { location: '/staff/seo?gsc=failed', 'cache-control': 'no-store' } });
  return new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store', 'set-cookie': `${STATE}=${state}; Path=/staff/seo; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
}
