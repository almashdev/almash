import { NextResponse, type NextRequest } from 'next/server';
import { clearCookieHeader, cookieName, open } from '@kit/sso/session.ts';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { SLUG } from '@/server/session';

// Sign out here: the session id is revoked in the database, so a copied cookie stops working at once.
export const dynamic = 'force-dynamic';
export async function POST(req: NextRequest) {
  const s = await open(req.cookies.get(cookieName(SLUG))?.value, env.sessionSecret()).catch(() => null);
  if (s) await call('session_revoke', s.sid, 'sign_out');
  const res = NextResponse.redirect(`${env.origin()}/`, 303);
  res.headers.append('set-cookie', clearCookieHeader(SLUG));
  return res;
}
