'use server';
import { getSession } from '@/lib/server/session';
import { runAction, type ActResult } from '@/lib/server/actions';

/** The one server action behind every portal button (components/Act.tsx). Needs a signed-in aal2 session. */
export async function act(action: string, payload: Record<string, unknown>): Promise<ActResult> {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return { ok: false, message: 'Your session has ended. Sign in again.' };
  return runAction(s, String(action), payload ?? {});
}
