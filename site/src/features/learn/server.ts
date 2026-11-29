import 'server-only';
import { createLearn, type LearnRpc } from '@kit/learn/index.ts';
import { redirect } from 'next/navigation';
import { callNamed } from '@/server/db';
import { requireStaff } from '@/server/session';

// Guides, academy and investor deck (kit learn, docs/kit/guides-academy-deck.md in the platform repo). Every call is a
// function of schema app from the learn migration; the staff id always comes from the signed-in session.
const learnRpc: LearnRpc = callNamed as unknown as LearnRpc;
export const learn = createLearn(learnRpc);
export const LEARN = { guide: '/staff/guide', academy: '/staff/academy', setup: '/staff/academy-setup', deck: '/staff/deck' } as const;

/** The academy setup and the investor deck: Admin and the owner only (the database checks it again on every call). */
export async function requireLearnAdmin(next: string) {
  const staff = await requireStaff(next);
  if (!(await learn.isAdmin(staff.session.staff_id))) redirect('/staff');
  return staff;
}
