import { call } from '@/lib/db/repo';
import { requireStaff } from '@/lib/server/session';
import { Act } from '@/components/Act';
import { AlertLink } from '@/components/AlertLink';
import { LiveRefresh } from '@/components/LiveRefresh';
import { ApprovalQueue, type Approval } from '@/components/ApprovalQueue';
import { Badge, Biz, Filters, PageHead, Search, Table, Tabs, when, type Col } from '@/components/ui';

import type { Me } from '@/app/(portal)/layout';

export const metadata = { title: 'Inbox' };
type Q = { rows: Approval[]; by_business: Record<string, number>; by_kind: Record<string, number>; names: Record<string, string> };
type W = { type: 'todo' | 'alert'; business: string; business_name: string; id: string; title: string; detail: string | null; rank: number; due_at: string | null;
  url: string; at: string; mine: boolean; assignee_name: string | null; severity: string | null; seen: boolean | null };

// The one Admin inbox (0015): every business's approvals in one queue, and every business's To dos and alerts in one
// list. Read from the hub's 30-second copies, so the page is fast whatever a business is doing; decisions go to the
// business, which decides by its own rules.
export default async function Inbox({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const s = await requireStaff('/inbox');
  const tab = sp.tab === 'work' ? 'work' : 'approvals';
  const [me, q, b, work] = await Promise.all([
    call<Me>('portal_me', s.staff_id),
    call<Q>('portal_approvals', s.staff_id, null, null, 'pending'),
    call<{ approvals: number; work: number; unseen_alerts: number }>('portal_badges', s.staff_id),
    tab === 'work' ? call<W[]>('portal_work', s.staff_id, sp.business || null) : Promise.resolve([] as W[])
  ]);
  const names = Object.fromEntries(me.businesses.map((x) => [x.slug, x.name]));   // the owner's order, everywhere
  const cols: Array<Col<W>> = [
    { key: 'rank', label: 'Urgency', render: (w) => w.type === 'alert' ? <Badge s={w.severity ?? 'info'}>{w.severity === 'urgent' ? 'Urgent alert' : 'Alert'}</Badge>
      : <Badge s={w.rank === 1 ? 'urgent' : w.rank === 2 ? 'warn' : 'info'}>{['', 'Urgent', 'Soon', 'Later'][w.rank]}</Badge> },
    { key: 'business_name', label: 'Business', render: (w) => <Biz slug={w.business} name={w.business_name} /> },
    { key: 'title', label: 'What', render: (w) => <>{w.type === 'alert' ? <AlertLink business={w.business} id={w.id} url={w.url} seen={w.seen}>{w.title}</AlertLink> : <a href={w.url} target="_blank" rel="noreferrer">{w.title}</a>}{w.detail && <div className="small muted">{w.detail}</div>}</> },
    { key: 'due_at', label: 'Due', render: (w) => (w.due_at ? when(w.due_at) : '') },
    { key: 'assignee_name', label: 'With', render: (w) => (w.mine ? <b>You</b> : w.assignee_name) },
    { key: 'actions', label: '', render: (w) => w.type === 'todo' ? (
      <span className="row">
        <Act action="todo.close" payload={{ business: w.business, id: w.id }} label="Close" guide="todo-close" fields={[{ name: 'note', label: 'Note (optional)', type: 'textarea' }]} done="Closed." />
        {!w.mine && <Act action="todo.assign" payload={{ business: w.business, id: w.id, staff_id: s.staff_id }} label="Take it" done="Yours." />}
      </span>) : !w.seen ? <Act action="alerts.seen" payload={{ business: w.business, id: w.id }} label="Seen" done="Marked seen." /> : null }
  ];
  return (
    <>
      <LiveRefresh />
      <PageHead title="Inbox" purpose="Everything waiting for you across every business, in one place. Decisions go to the business and are recorded there.">
        <Search action="/people" placeholder="Find a customer in any business" />
      </PageHead>
      <Tabs current={`/inbox${tab === 'work' ? '?tab=work' : ''}`} items={[['/inbox', 'Approvals', b.approvals], ['/inbox?tab=work', 'To dos and alerts', b.work + b.unseen_alerts]]} />
      {tab === 'approvals'
        ? <ApprovalQueue rows={q.rows} names={names} />
        : <>
            <Filters base="/inbox" name="business" value={sp.business ?? ''} sp={sp} options={[['', 'All'], ...Object.entries(names)]} />
            <Table cols={cols} rows={work} rowKey={(w) => `${w.type}:${w.business}:${w.id}`} sort={false} empty="Nothing open. Well done." testId="work" />
          </>}
    </>
  );
}
