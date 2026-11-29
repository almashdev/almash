import '../../../../../../../packages/kit/src/calls/calls.css';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { PageHead } from '@/components/ui';
import { CallRoom } from '../../../../../../../packages/kit/src/calls/CallRoom.tsx';
import type { Slide } from '@/components/MeetingDeck';

export const metadata = { title: 'Staff meeting: live' };
export const dynamic = 'force-dynamic';
type State = { admin: boolean; title: string; calls: string; fallback_url: string | null; deck: { slides: Slide[] } | null };

// The meeting call in the hub (0017; kit calls): the video, the slides in sync with the presenter (an Admin), chat,
// raised hands; an Admin also sees who is in and who has not joined. Off until the shared LiveKit is configured: the
// outside link is offered instead.
export default async function MeetingLive() {
  const s = await requireStaff('/meeting/live');
  const m = await call<State>('meeting_state', s.staff_id);
  return (
    <>
      <PageHead title={m.title} purpose="The weekly staff meeting. Your camera and microphone open when you press Join." />
      <CallRoom api="/api/meet" join={{ as: { room: 'meeting' } }} title={m.title} slides={m.deck?.slides ?? []} live={m.admin} fallbackUrl={m.fallback_url} leaveHref="/meeting" />
    </>
  );
}
