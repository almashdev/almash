import '../../../../../../packages/kit/src/calls/calls.css';
import '../../../hub.css';
import { call } from '@/lib/db/repo';
import { CallRoom } from '../../../../../../packages/kit/src/calls/CallRoom.tsx';

export const metadata = { title: 'Your Almash interview', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
type Guest = { ok: boolean; error?: string; first_name: string; role_title: string; starts_at: string; open: boolean };
const at = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));

// A candidate's interview link (0017): no account; the link is theirs alone and opens 15 minutes before the call.
export default async function GuestCall({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const g = await call<Guest>('meet_guest', token).catch(() => null);
  return (
    <main className="call-guest stack">
      <h1>Almash interview</h1>
      {!g?.ok ? <p className="alert" role="alert">{g?.error ?? 'This link is not valid.'}</p> : <>
        <p>Hi {g.first_name}, this is your short interview for {g.role_title}, {at(g.starts_at)} Toronto time.</p>
        {g.open ? <CallRoom api="/api/meet" join={{ as: { token }, guest: true }} title="Your interview" leaveHref={`/meet/i/${token}`} />
          : <p className="muted">The call opens 15 minutes before your interview. Keep this page and come back then.</p>}
      </>}
    </main>
  );
}
