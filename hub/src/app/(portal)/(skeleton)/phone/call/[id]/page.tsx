import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { CallButton } from '@/components/PortalPhone';
import { Card, PageHead } from '@/components/ui';

export const metadata = { title: 'Call' };
type Intent = { id: string; number: string; name: string | null; business: string | null; about_kind: string | null; about_id: string | null; open: boolean };

// A call a business asked for (0011): its Call button opened this page. Only the person it is for sees it; the call is
// placed in this browser on the shared line. Greet with your own name.
export default async function CallIntent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireStaff(`/phone/call/${id}`);
  const x = /^[0-9a-f-]{36}$/.test(id) ? await call<Intent | null>('voice_intent_get', s.staff_id, id) : null;
  if (!x) return <><PageHead title="Call" purpose="This call is not yours or does not exist." /><p><Link className="btn" href="/phone">Open Phone</Link></p></>;
  const who = x.name ?? x.number;
  return (
    <>
      <PageHead title={`Call ${who}`} purpose="The call goes out from the shared line. Greet with your own name." />
      <Card title={who}>
        <p className="small muted">{[x.business, x.about_kind && x.about_id ? `${x.about_kind} ${x.about_id}` : null].filter(Boolean).join(', ')}</p>
        {x.open ? <CallButton intent={x.id} name={x.name} label={`Call ${who}`} />
          : <p className="small">This call was already placed or has expired. Press Call on the record again.</p>}
      </Card>
    </>
  );
}
