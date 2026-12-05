import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Card, PageHead, when } from '@/components/ui';

export const metadata = { title: "What's new" };
type U = { id: number; at: string; business_name: string | null; title: string; summary: string };

// What's new (the CarmaCars feed): the tech updates the weekly staff meeting deck holds, for every staff member.
export default async function WhatsNew() {
  const s = await requireStaff('/whats-new');
  const rows = await call<U[]>('portal_whats_new', s.staff_id);
  return (
    <>
      <PageHead title="What's new" purpose="Changes to the hub and to your businesses, newest first." />
      {rows.length === 0 && <p className="h-empty">No updates yet.</p>}
      {rows.map((u) => (
        <Card key={u.id} title={u.title} aside={<span className="muted small">{when(u.at, false)}{u.business_name ? `, ${u.business_name}` : ''}</span>}>
          <p>{u.summary}</p>
        </Card>))}
    </>
  );
}
