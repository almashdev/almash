import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';
import { buildIcs, type IcsDay } from '../../../../../../packages/kit/src/calendar/ics.ts';

// Add to calendar: the weekly staff meeting as a plain download (METHOD:PUBLISH), the same event the emailed invite is.
export const dynamic = 'force-dynamic';
type State = { on: boolean; dow: number; minutes: number; title: string; next_at: string | null; skipped: Array<{ meeting_at: string }> };
export async function GET() {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return new NextResponse(null, { status: 401 });
  const m = await call<State>('meeting_state', s.staff_id).catch(() => null);
  if (!m?.on || !m.next_at) return new NextResponse(null, { status: 404 });
  const start = new Date(m.next_at);
  const base = (process.env.HUB_PUBLIC_URL ?? 'https://hub.almash.ca').replace(/\/+$/, '');
  const ics = buildIcs({ method: 'PUBLISH', uid: `meeting-${s.staff_id}@almash.ca`, sequence: 0, start, end: new Date(start.getTime() + m.minutes * 60_000),
    weekly: (['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as IcsDay[])[m.dow - 1], exdates: m.skipped.map((x) => new Date(x.meeting_at)), summary: m.title,
    location: `${base}/meeting/live`, organizer: { name: 'Almash', email: 'team@almash.ca' } });
  return new NextResponse(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="almash-staff-meeting.ics"', 'cache-control': 'no-store' } });
}
