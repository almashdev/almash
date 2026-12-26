import Link from 'next/link';
import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Card, Kv, PageHead, when } from '@/components/ui';
import { DeckView, type Slide } from '@/components/MeetingDeck';

import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Staff meeting' };
export const dynamic = 'force-dynamic';
type State = {
  admin: boolean; on: boolean; dow: number; at: string; minutes: number; title: string; calls: 'in_site' | 'link'; fallback_url: string | null;
  next_at: string | null; open: boolean; skipped: Array<{ meeting_at: string; reason: string }>;
  deck: { week_of: string; built_at: string; slides: Slide[] } | null; birthday: { month: number; day: number } | null;
  updates: Array<{ id: number; at: string; business: string | null; title: string; summary: string }> | null; past: Array<{ room: string; people: number }> | null;
};
const DAYS: Array<[string, string]> = [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['7', 'Sunday']];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The weekly Almash staff meeting (0017): one meeting for every business. Everyone: when it is, Join, Add to calendar,
// this week's deck and their own birthday for the slide. An Admin: the schedule, skipping a week, the incident, tech
// updates and who came to the last meetings. Calendar invites go by email by themselves.
export default async function Meeting() {
  const s = await requireStaff('/meeting');
  // the database answers only the Almash team: a person with no role yet sees words, not a crash
  const team = await call<Me>('portal_me', s.staff_id);
  if (!team.is_owner && !team.businesses.length) return <PageHead title="Staff meeting" purpose="This opens when you have a role in a business. Ask the owner." />;
  const m = await call<State>('meeting_state', s.staff_id);
  const incident = m.deck?.slides.find((x) => x.key === 'incident');
  return (
    <>
      <PageHead title="Staff meeting" purpose="One weekly meeting for the whole Almash team: news, numbers and shout-outs. The invite is in your email and your calendar." />
      <Card title={m.on ? m.title : 'The staff meeting is off'} testId="meeting-next">
        {m.on && m.next_at ? <>
          <Kv rows={[['Next meeting', when(m.next_at)], ['Every week', `${DAYS[m.dow - 1]?.[1]} at ${m.at}, Toronto time, ${m.minutes} minutes`],
            ['How', m.calls === 'in_site' ? 'In the hub: camera and microphone open only when you press Join' : 'By the outside call link']]} />
          <div className="row">
            {m.calls === 'in_site'
              ? (m.open ? <Link className="btn btn--primary" href="/meeting/live" data-testid="meeting-join">Join the meeting</Link>
                : <button type="button" className="btn btn--primary" disabled title="The meeting room opens 15 minutes before the meeting">Join the meeting</button>)
              : m.fallback_url && <a className="btn btn--primary" href={m.fallback_url} target="_blank" rel="noopener noreferrer">Join by the call link</a>}
            <a className="btn btn--ghost" href="/api/meet/ics" data-testid="meeting-ics">Add to calendar</a>
          </div>
          {m.skipped.length > 0 && <p className="small muted">Skipped: {m.skipped.map((x) => `${when(x.meeting_at, false)} (${x.reason})`).join(', ')}</p>}
        </> : <p className="muted">There is no meeting on the calendar.</p>}
      </Card>

      {m.deck && <Card title="This week's slides" testId="meeting-deck" aside={<span className="small muted">Built {when(m.deck.built_at)}</span>}>
        <DeckView slides={m.deck.slides} />
      </Card>}

      <Card title="Your birthday on the slide" testId="meeting-birthday">
        <p className="small muted">Optional. The team sees the month and day on the meeting slide the week it comes, never the year.</p>
        <div className="row">
          <span>{m.birthday ? `${MONTHS[m.birthday.month - 1]} ${m.birthday.day}` : 'Not set'}</span>
          <Act action="birthday.save" label={m.birthday ? 'Change' : 'Add my birthday'} done="Saved." fields={[
            { name: 'month', label: 'Month', type: 'select', options: MONTHS.map((x, i) => [String(i + 1), x]), value: m.birthday?.month ?? '', required: true },
            { name: 'day', label: 'Day', type: 'number', value: m.birthday?.day ?? '', required: true }]} />
          {m.birthday && <Act action="birthday.save" payload={{ month: null, day: null }} label="Remove" confirm="Remove your birthday from the meeting slide?" done="Removed." />}
        </div>
      </Card>

      {m.admin && <>
        <Card title="Schedule (Admin)" testId="meeting-admin">
          <div className="row">
            <Act action="meeting.save" label="Change the schedule" submitLabel="Save" variant="primary" done="Saved." fields={[
              { name: 'on', label: 'The meeting is on', type: 'bool', value: m.on },
              { name: 'dow', label: 'Day', type: 'select', options: DAYS, value: String(m.dow), required: true },
              { name: 'at', label: 'Time (Toronto)', type: 'time', value: m.at, required: true },
              { name: 'minutes', label: 'Minutes', type: 'number', value: m.minutes, required: true },
              { name: 'title', label: 'Title', value: m.title, required: true },
              { name: 'calls', label: 'Calls', type: 'select', options: [['in_site', 'In the hub'], ['link', 'The outside call link']], value: m.calls },
              { name: 'fallback_url', label: 'Outside call link (https)', value: m.fallback_url ?? '', hint: 'Used when calls in the hub are off.' }]} />
            {m.next_at && <Act action="meeting.skip" payload={{ at: m.next_at }} label="Skip the next meeting" fields={[{ name: 'reason', label: 'Why (everyone sees it)', required: true }]} done="Skipped." />}
            {m.skipped.map((x) => <Act key={x.meeting_at} action="meeting.skip" payload={{ at: x.meeting_at, reason: null }} label={`Put back ${when(x.meeting_at, false)}`} done="Back on." />)}
          </div>
        </Card>
        <Card title="Deck (Admin)">
          <div className="row">
            <Act action="meeting.deck" payload={{ op: 'update' }} label="Add a tech update" fields={[{ name: 'title', label: 'Title', required: true }, { name: 'summary', label: 'What changed, in one or two sentences', type: 'textarea', required: true }]} done="Added." />
            <Act action="meeting.deck" payload={{ op: 'incident' }} label="Choose the top incident" done="Saved." fields={[
              { name: 'pick', label: 'One of this week’s alerts', type: 'select', options: [['', 'The most serious (automatic)'], ...(incident?.candidates ?? []).map((c) => [c.ref, c.label] as [string, string])], value: incident?.pick_ref ?? '' },
              { name: 'note', label: 'Or describe it yourself', type: 'textarea' }]} />
            <Act action="meeting.deck" payload={{ op: 'rebuild' }} label="Rebuild the slides" done="Rebuilt." />
          </div>
          {m.updates?.length ? <ul className="h-list">{m.updates.map((u) => <li key={u.id}><span><b>{u.title}</b> {u.summary}</span><span className="small muted">{when(u.at)}</span></li>)}</ul> : <p className="small muted">No tech update yet.</p>}
        </Card>
        <Card title="Last meetings (Admin)">
          {m.past?.length ? <ul className="h-list">{m.past.map((x) => <li key={x.room}><span>{x.room.replace('hub-meeting-', '')}</span><span>{x.people} joined</span></li>)}</ul> : <p className="small muted">Attendance shows here after the first meeting in the hub.</p>}
        </Card>
      </>}
    </>
  );
}
