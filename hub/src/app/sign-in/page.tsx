import { redirect } from 'next/navigation';
import { getAnySession, safeNext } from '@/lib/server/session';
import { SignInForm } from './forms';

export const metadata = { title: 'Sign in' };

export default async function SignIn({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const s = await getAnySession();
  if (s?.aal === 'aal2') redirect(next);
  if (s) redirect(`/sign-in/second-factor?next=${encodeURIComponent(next)}`);
  return (
    <main className="h-auth stack">
      <h1>Almash staff sign-in</h1>
      <p className="muted">One sign-in for every Almash business.</p>
      {sp.set && <p className="muted">Password saved. Sign in to finish.</p>}
      {sp.ended && <p className="alert">Your session ended. Sign in again.</p>}
      <SignInForm next={next} />
    </main>
  );
}
