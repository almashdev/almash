import { redirect } from 'next/navigation';
import { getAnySession, safeNext } from '@/lib/server/session';
import { CodeForm, EnrolForm } from '../forms';

export const metadata = { title: 'Second factor' };

export default async function SecondFactor({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const s = await getAnySession();
  if (!s) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const stepUp = sp.step_up === '1';
  if (s.aal === 'aal2' && !stepUp) redirect(next);
  return (
    <main className="h-auth stack">
      <h1>{s.enrolled || s.is_demo ? (stepUp ? 'Confirm it is you' : 'Second factor') : 'Set up your authenticator'}</h1>
      <p className="muted">{s.email}</p>
      {s.enrolled || s.is_demo ? <CodeForm next={next} stepUp={stepUp} /> : <EnrolForm next={next} />}
    </main>
  );
}
