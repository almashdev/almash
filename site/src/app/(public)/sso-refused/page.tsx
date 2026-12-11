import Link from 'next/link';

export const metadata = { title: 'Sign-in did not finish | Almash', robots: { index: false, follow: true } };
const WHY: Record<string, string> = { state: 'The sign-in took too long or was started in another tab.', code: 'The hub could not confirm the sign-in.', no_second_factor: 'Confirm your second step at the hub first.', stale_second_factor: 'The hub did not ask for your second step again. Start the money action again.', unknown_role: 'Your account has no role on this site yet. Ask an Almash Admin.' };
export default async function Refused({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const why = (await searchParams).why ?? '';
  return (
    <section className="section">
      <div className="wrap narrow">
        <h1 className="h-1">Sign-in did not finish</h1>
        <p className="lead">{WHY[why] ?? 'The sign-in could not be verified.'} Nothing was changed.</p>
        <div className="actions"><Link className="btn-a btn-a--solid" href="/sso/start">Try signing in again</Link></div>
      </div>
    </section>
  );
}
