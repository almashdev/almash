import { NextResponse, type NextRequest } from 'next/server';
import { call } from '@/lib/db/repo';
import { randomToken, sha256hex } from '@/lib/crypto/enc';
import { getAnySession } from '@/lib/server/session';
import { env } from '@/lib/server/env';

// 6.5 steps 2 to 4. The redirect goes only to the business's registered sso_redirect (from hub.business, never from
// the request), with a 60-second single-use code and the business's own state.
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const biz = q.get('biz') ?? ''; const state = q.get('state') ?? ''; const nonce = q.get('nonce') ?? '';
  const base = env.publicUrl();
  if (!/^[a-z]{3,12}$/.test(biz) || !/^[\w-]{16,128}$/.test(state) || !/^[\w-]{16,128}$/.test(nonce)) return new NextResponse('Bad sign-in request.', { status: 400 });
  // A step-up (`fresh=1`, a money action): `fa` is when it began. A code is issued only after a second factor passed at or after it,
  // so a warm session is never reused. The first visit fixes `fa`; coming back from the second-factor page keeps it.
  const fresh = q.get('fresh') === '1';
  const nowS = Math.floor(Date.now() / 1000);
  const faQ = Number(q.get('fa'));
  const fa = fresh && Number.isInteger(faQ) && faQ > nowS - 600 && faQ <= nowS + 5 ? faQ : nowS;
  const self = `/sso/authorize?${new URLSearchParams({ biz, state, nonce, ...(fresh ? { fresh: '1', fa: String(fa) } : {}) })}`;
  const s = await getAnySession();
  if (!s) return NextResponse.redirect(`${base}/sign-in?next=${encodeURIComponent(self)}`, 303);
  if (s.aal !== 'aal2') return NextResponse.redirect(`${base}/sign-in/second-factor?next=${encodeURIComponent(self)}`, 303);
  if (fresh && !(await call<boolean>('second_factor_since', s.sid, new Date(fa * 1000)))) {
    return NextResponse.redirect(`${base}/sign-in/second-factor?step_up=1&next=${encodeURIComponent(self)}`, 303);
  }
  const code = randomToken(32);
  const r = await call<{ ok: boolean; error?: string; redirect?: string; name?: string }>('sso_authorize', s.sid, biz, nonce, sha256hex(code));
  if (!r.ok) {
    if (r.error === 'sign_in') return NextResponse.redirect(`${base}/sign-in?next=${encodeURIComponent(self)}`, 303);
    if (r.error === 'rate_limited') return new NextResponse('Too many sign-ins in a minute. Wait a moment.', { status: 429, headers: { 'retry-after': '60' } });
    return NextResponse.redirect(`${base}/no-access?biz=${encodeURIComponent(r.name ?? biz)}`, 303);
  }
  const to = new URL(r.redirect!);
  to.searchParams.set('code', code); to.searchParams.set('state', state);
  return NextResponse.redirect(to.toString(), 303);
}
