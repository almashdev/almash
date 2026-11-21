import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { Card, Kv, PageHead } from '@/components/ui';

export const metadata = { title: 'My notifications' };
type P = { digest_morning: boolean; digest_eod: boolean; locked: string[]; times: { morning: string | null; eod: string | null; zone: string } };

// A staff member's own notification choices: the morning and end-of-day digests. Sign-in codes and account mail are
// locked, because losing them locks people out. Times are Toronto time.
export default async function Preferences() {
  const s = await requireStaff();
  const p = await call<P>('notify_get', s.staff_id);
  return (
    <>
      <PageHead title="My notifications" purpose="Choose which digests reach you. They go by email, once a day each, at the times set for Almash." />
      <Card title="Digests">
        <Kv rows={[['Morning digest', `${p.digest_morning ? 'on' : 'off'} (${p.times.morning ?? 'not set'}, ${p.times.zone})`], ['End-of-day digest', `${p.digest_eod ? 'on' : 'off'} (${p.times.eod ?? 'not set'}, ${p.times.zone})`], ['Always sent', p.locked.join(', ')]]} />
        <p className="row"><Act action="notify.save" label="Change my digests" variant="primary" done="Saved." fields={[
          { name: 'digest_morning', label: 'Morning digest', type: 'bool', value: p.digest_morning }, { name: 'digest_eod', label: 'End-of-day digest', type: 'bool', value: p.digest_eod }]} /></p>
      </Card>
    </>
  );
}
