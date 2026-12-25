'use server';
import { revalidatePath } from 'next/cache';
import { call, dbMessage } from '@/lib/db/repo';

export type YesState = { error: string } | null;
export async function sayYes(_: YesState, f: FormData): Promise<YesState> {
  const token = String(f.get('token') ?? '');
  try { await call('hire_referral_accept', token, String(f.get('country') ?? '').slice(0, 2)); } catch (e) { return { error: dbMessage(e) }; }
  revalidatePath(`/careers/yes/${token}`);
  return null;
}
