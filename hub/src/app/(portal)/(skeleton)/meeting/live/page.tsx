import '../../../../../../../packages/kit/src/calls/calls.css';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { PageHead } from '@/components/ui';
import { CallRoom } from '../../../../../../../packages/kit/src/calls/CallRoom.tsx';
import type { Slide } from '@/components/MeetingDeck';
import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Staff meeting: live' };
export const dynamic = 'force-dynamic';
type State = { admin: boolean; title: string; calls: string; fallback_url: string | null; deck: { slides: Slide[] } | null };

// The meeting call in the hub (0017; kit calls): the video, the slides in sync with the presenter (an Admin), chat,
// raised hands; an Admin also sees who is in and who has not joined. Off until the shared LiveKit is configured: the
// outside link is offered instead.
export default async function MeetingLive() {
  const s = await requireStaff('/meeting/live');
  // a person with no role yet sees words, not a crash (as /meeting)
  const team = await call<Me>('portal_me', s.staff_id);
  if (!team.is_owner && !team.businesses.length) return <PageHead title="Staff meeting" purpose="This opens when you have a role in a business. Ask the owner." />;
  const m = await call<State>('meeting_state', s.staff_id);
  return (
    <>
      <PageHead title="Staff meeting" purpose="The weekly call of the whole team." />
      <CallRoom api="/api/meet" join={{ as: { room: 'meeting' } }} title={m.title} slides={m.deck?.slides ?? []} live={m.admin} fallbackUrl={m.fallback_url} leaveHref="/meeting" />
    </>
  );
}
