import Link from 'next/link';
import { getAnySession } from '@/lib/server/session';
import { signOutAction } from '../sign-in/actions';

export const metadata = { title: 'No access' };
// Where a person lands who may not open what they asked for. The App Review demo account has no hub pages at all: for it
// "Back to the hub" would only come back here, so it gets Sign out (as everyone does, to switch account).
export default async function NoAccess({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await getAnySession();
  return (
    <main className="h-auth stack">
      <h1>{s?.is_demo ? 'This account opens the business site only' : `You do not have access to ${(sp.biz ?? 'this business').slice(0, 60)}`}</h1>
      <p className="muted">{s?.is_demo ? 'The demo account signs in to the business it was made for. It has no pages here.' : 'Ask the owner to give you a role there.'}</p>
      <div className="row">
        {!s?.is_demo && <Link className="btn" href="/today">Back to the hub</Link>}
        {s && <form action={signOutAction}><button className="btn btn--ghost" type="submit">Sign out</button></form>}
      </div>
    </main>
  );
}
