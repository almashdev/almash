import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Card, Kv, PageHead, ago, when } from '@/components/ui';
import { deviceName } from '@/lib/ui/device';

export const metadata = { title: 'My settings' };
type P = { digest_morning: boolean; digest_eod: boolean; digest_weekly: boolean; locked: string[]; times: { morning: string | null; eod: string | null; weekly: string | null; zone: string } };
type Device = { id: string; created_at: string; last_seen_at: string; user_agent: string | null };

// A staff member's own settings: the digests they want, and the devices they are signed in on. Sign-in codes and account
// mail are locked, because losing them locks people out. Times are Toronto time.
export default async function Preferences() {
  const s = await requireStaff();
  const [p, devices] = await Promise.all([call<P>('notify_get', s.staff_id), call<Device[]>('my_sessions', s.staff_id)]);
  const row = (on: boolean, at: string | null, day = 'every day') => (on ? `on, ${day} at ${at ?? 'the set time'} Toronto time` : 'off');
  return (
    <div className="stack">
      <PageHead title="My settings" purpose="The emails you want, and where you are signed in." />
      <Card title="Digests by email">
        <Kv rows={[['Morning', row(p.digest_morning, p.times.morning)], ['End of day', row(p.digest_eod, p.times.eod)], ['The week', row(p.digest_weekly, p.times.weekly, 'Mondays')], ['Always sent', p.locked.join(', ')]]} />
        <div className="row h-after"><Act action="notify.save" label="Change my digests" variant="primary" done="Saved." submitLabel="Save" fields={[
          { name: 'digest_morning', label: 'Morning digest', type: 'bool', value: p.digest_morning }, { name: 'digest_eod', label: 'End-of-day digest', type: 'bool', value: p.digest_eod },
          { name: 'digest_weekly', label: 'The week, on Mondays', type: 'bool', value: p.digest_weekly, hint: 'For owners and admins: counts for each business, never an amount.' }]} /></div>
      </Card>
      <Card title="Where you are signed in" testId="devices">
        <ul className="h-list">{devices.map((d) => <li key={d.id}><span>{deviceName(d.user_agent)}{d.id === s.sid ? <b> (this one)</b> : ''}<span className="small muted"><br />Since {when(d.created_at)}, last used {ago(d.last_seen_at)} ago</span></span>
          {d.id !== s.sid && <Act action="device.end" payload={{ session: d.id }} label="Sign out" title="Sign out that device" confirm={`Sign out ${deviceName(d.user_agent)}? It is signed out of every business too.`} done="Signed out." />}</li>)}</ul>
        <p className="small muted">You do not know one of these? Sign it out and tell the owner.</p>
      </Card>
    </div>
  );
}
