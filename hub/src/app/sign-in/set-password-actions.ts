'use server';
import { createHash } from 'node:crypto';
import { redirect } from 'next/navigation';
import { call } from '@/lib/db/repo';
import { hashPassword, passwordOk } from '@/lib/auth/password';
import { ipHash } from '@/lib/server/session';

// The page behind the emailed one-time link (migration 0026). The token is hashed here; the database never sees it.
export type SetPasswordState = { error?: string } | null;
const BAD = 'This link has expired or was already used. Ask the owner for a new one.';

export async function setPasswordAction(_: SetPasswordState, fd: FormData): Promise<SetPasswordState> {
  const token = String(fd.get('token') ?? '');
  const a = String(fd.get('password') ?? '');
  const b = String(fd.get('again') ?? '');
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return { error: BAD };
  if (!passwordOk(a)) return { error: 'Use 12 characters or more.' };
  if (a !== b) return { error: 'The two passwords do not match.' };
  const ok = await call<boolean>('setup_link_use', createHash('sha256').update(token).digest('hex'), await hashPassword(a), await ipHash());
  if (!ok) return { error: BAD };
  redirect('/sign-in?set=1');
}
