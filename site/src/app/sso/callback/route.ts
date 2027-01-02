import { NextResponse, type NextRequest } from 'next/server';
import { exchangeCode, readFlowCookie } from '@kit/sso/flow.ts';
import { verifyAssertion } from '@kit/sso/verify.ts';
import { newSession, setCookieHeader } from '@kit/sso/session.ts';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { hubPost } from '@/server/hub';
import { ROLES, SLUG, sealSession } from '@/server/session';
import { hubKeys, jtiStore } from '@/server/sso';

// Steps 5 to 8: the state cookie is checked, the one-time code is traded for the hub's signed assertion on the private
// network, the assertion is verified (signature, audience, age, nonce, second factor, a fresh one after a step-up, role, single use), and the
// 12 hour staff session starts. Any failure sends the person back to the hub with a plain message, never a default role.
export const dynamic = 'force-dynamic';
const FLOW_COOKIE = `__Host-${SLUG}_sso`;

export async function GET(req: NextRequest) {
  const origin = env.origin();
  const refuse = (why: string) => {
    const res = NextResponse.redirect(`${origin}/sso-refused?why=${encodeURIComponent(why)}`, 303);
    res.headers.append('set-cookie', `${FLOW_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
    return res;
  };
  const q = req.nextUrl.searchParams;
  const flow = readFlowCookie(req.cookies.get(FLOW_COOKIE)?.value, q.get('state'));
  if (!flow) return refuse('state');
  const assertion = await exchangeCode(async (path, body) => { const r = await hubPost(path, body); if (!r.ok) throw new Error(r.code); return r.data; }, q.get('code') ?? '');
  if (!assertion) return refuse('code');
  const v = await verifyAssertion(assertion, { slug: SLUG, nonce: flow.nonce, roles: ROLES, jti: jtiStore, keys: hubKeys(), issuer: env.hubIssuer(), minSfa: flow.minSfa });
  if (!v.ok) return refuse(v.reason);
  const c = v.claims;
  const session = newSession({ sid: c.sid, sub: c.sub, role: c.role, functions: c.functions, aal: c.aal, sfa: c.sfa, mv: c.mv });   // before the sign-in is kept: an end that lands in between is later than this start
  const kept = await call<{ refused?: boolean }>('staff_sign_in', { id: c.sub, email: c.email, name: c.name || c.email, role: c.role, owner: c.owner, mv: c.mv });
  if (kept.refused) return refuse('unknown_role');
  const res = NextResponse.redirect(`${origin}${flow.next}`, 303);
  res.headers.append('set-cookie', setCookieHeader(SLUG, await sealSession(session)));
  res.headers.append('set-cookie', `${FLOW_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
  res.headers.set('cache-control', 'no-store');
  return res;
}
