import '../../../../../../../../packages/kit/src/calls/calls.css';
import { notFound } from 'next/navigation';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Kv, PageHead, when } from '@/components/ui';
import { CallRoom } from '../../../../../../../../packages/kit/src/calls/CallRoom.tsx';

export const metadata = { title: 'Interview call' };
export const dynamic = 'force-dynamic';
type Joined = { title: string; meeting_at: string | null; minutes: number };

// An interview in the hub (0017): the interviewer hosts; the candidate joins from their emailed link.
export default async function InterviewCall({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const s = await requireStaff(`/hiring/interview/${id}`);
  const j = await call<Joined>('meet_join', s.staff_id, { room: 'interview', candidate_id: id }).catch(() => null);
  if (!j) notFound();
  return (
    <>
      <PageHead title={j.title} purpose="The candidate joins from the link in their invite. You host: you may mute or remove someone." />
      <CallRoom api="/api/meet" join={{ as: { room: 'interview', candidate_id: id } }} title={j.title} live leaveHref="/hiring"
        side={<Kv rows={[['Booked for', j.meeting_at ? when(j.meeting_at) : 'No time set'], ['Length', `${j.minutes} minutes`]]} />} sideTitle="Interview" />
    </>
  );
}
